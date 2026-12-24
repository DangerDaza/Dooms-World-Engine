---
tags:
  - dwe/screen
status: on main
since: PR 8
updated: 2026-12-13
---
# Finished chapters

A finished chapter opens to read. Nothing can be added to it or changed.

![[chapter-finished-desktop.webp]]

## What it does

- In the [[Chapter list]], a finished chapter carries a lock and says **Read**.
- It opens in the same view as a chapter in play, drawn as [[Doom Scroll]], with a **Finished** tag by its title.
- It starts at its **first** message, not its last. It shows 40 messages at a time; **Show more of this chapter** adds the next 40, and a line says how many are showing.
- There is no message box. In its place: "This chapter is finished. You can read it here, but not add to it or change it." and **Back to the chapters**.
- There are no buttons on a message, with one exception: while [[Reading aloud]] is switched on, each message has its speaker, so a finished chapter can be read to you. It changes nothing.
- The ⋯ options still let you switch between Rows and Cards.

A chapter becomes finished when you press **Finish**, or when a new chapter is started in the same campaign. While no chapter is open in the campaign, **Reopen** puts a finished one back in play.

## Why it's there

Dazia approved it on 11 Dec 2026: a finished chapter opens read only, with a lock and a "finished" tag, and the open chapter is the one place you play. A story's past chapters should be like the earlier chapters of a book: there to reread, safe from being changed by accident.

## How it works

A finished chapter is **never** opened as SillyTavern's chat. Its messages are read straight from the chat's file and handed to the chapter view through a small stand-in that has nothing in it that could change anything.

Why not just open the chat and hide the message box? Because that would not be airtight. SillyTavern's own screen, its keyboard shortcuts and other extensions could still write to an open chat, and SillyTavern's "generate" cannot be cleanly blocked from outside.

So:

- Entering a finished chapter to play is refused.
- Finishing the chapter you are in closes its chat in SillyTavern.
- A finished chapter is not "in play": it gets no prompts and no player name.

## Rules to keep

- Don't make a finished chapter readable by opening its chat in SillyTavern and hiding the box.

## Waiting on Dazia

- A finished chapter is read from its first message, 40 at a time.
- A finished chapter can be reopened while no other chapter is open.

## Known gaps

- A finished chapter's chat can still be opened by hand from SillyTavern's own chat list and typed in there. DWE treats it as not in play: no prompts, no player name.
- A chapter cannot be deleted.

## Where it lives

`src/readChat.js` (the stand-in the view reads), `src/play.js` (`read`, `close`), `src/sillytavern.js` (`readChat`), `src/chapterView.js` and `src/chapterScreens.js` (the reading form of the view).

## Related

- [[Chapter list]]
- [[Chapter view]]
- [[Playing a chapter]]
