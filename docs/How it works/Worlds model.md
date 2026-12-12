---
tags:
  - dwe/how-it-works
status: on main
since: PR 1
changed: PR 37
updated: 2026-12-12
---
# Worlds model

The data behind [[World, Campaign, Story, Chapter]]: what each level keeps, and the rules built into it.

## What it keeps

**A world**

- name, description
- kind, colours, seed (how its sphere is drawn; see [[World spheres]])
- lorebooks it uses
- its campaigns
- when it was made and last changed

**A campaign**

- name, description, symbol
- lorebooks it uses
- its stories
- its Scene Zero intros: the ways a story in it can begin, up to 40 (see [[Scene Zero intros]])
- when it was made

**A story**

- name, description
- lorebooks it uses
- its chapters, in order
- its own intro: a copy of the one it began with, or none
- its quests (see [[Quests]])
- when it was made

**A chapter**

- title
- status: open or finished
- players: up to 8 character ids
- its chat's file name
- summary: one line for the chapter list, typed by you
- recap: a longer text; the field exists, nothing writes it yet
- when it started, ended, and was last played

**An intro:** its own id, a title and the text. The code and the files call the list `openings`, the name it had before. **A story's own intro:** a title, the text, and the id of the campaign intro it was copied from (empty when it was written for that story alone).

## The rules built in

**One open chapter per campaign.** The data keeps this itself, so no screen can break it:

- Adding a chapter finishes whichever chapter was open anywhere in the campaign.
- Reopening a finished chapter is refused while another is open.
- Reading an older file that holds several open chapters keeps the one played last open and finishes the others.

**Nothing changes in place.** Every function takes a world and hands back a new one. The screen saves what it was handed. That is what makes it safe to test and hard to corrupt.

**A story's intro is a copy.** Making a story with an intro copies the title and text onto the story. Nothing afterwards keeps the two in step, on purpose: changing or deleting the campaign's intro leaves every story that began with it as it was.

**A world's older saved openings are handed down.** Before PR 37 a world kept saved openings of its own. Reading such a file gives a copy of each to every campaign in that world, and the world keeps none. A world with no campaign yet holds on to them until it has one.

**Everything is cleaned.** Loading a world runs it through a cleaning step level by level: bad ids, duplicates and malformed parts are dropped; text is trimmed to its limit (see [[Limits]]); a world from before kinds becomes a planet.

**No character, anywhere above a chapter.** A campaign and a story hold no character. See [[Ground rules]].

## Why it's there

It is one plain module with no SillyTavern in it, so the whole structure can be checked by tests in a fraction of a second, and could be carried to another platform unchanged. See [[Why it was rebuilt]].

## Known gaps

- `recap` is kept but nothing fills it.
- There is no function to delete a chapter, or to move a chapter or story somewhere else.

## Where it lives

`src/model.js`, and `src/openings.js` for the intros (adding, changing and deleting one, a story's copy). Tests: `test/model.test.mjs`, `test/chapterList.test.mjs`, `test/openings.test.mjs`.

## Related

- [[Storage]]
- [[Chapter list]]
- [[Ids, not names]]
