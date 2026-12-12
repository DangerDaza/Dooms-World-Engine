---
tags:
  - dwe/how-it-works
status: on main
since: PR 1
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
- saved openings, reusable in any chapter of this world
- when it was made and last changed

**A campaign**

- name, description, symbol
- lorebooks it uses
- its stories
- when it was made

**A story**

- name, description
- lorebooks it uses
- its chapters, in order
- when it was made

**A chapter**

- title
- status: open or finished
- players: up to 8 character ids
- its chat's file name
- summary: one line for the chapter list, typed by you
- recap: a longer text; the field exists, nothing writes it yet
- when it started, ended, and was last played

**A saved opening:** a title and the text.

## The rules built in

**One open chapter per campaign.** The data keeps this itself, so no screen can break it:

- Adding a chapter finishes whichever chapter was open anywhere in the campaign.
- Reopening a finished chapter is refused while another is open.
- Reading an older file that holds several open chapters keeps the one played last open and finishes the others.

**Nothing changes in place.** Every function takes a world and hands back a new one. The screen saves what it was handed. That is what makes it safe to test and hard to corrupt.

**Everything is cleaned.** Loading a world runs it through a cleaning step level by level: bad ids, duplicates and malformed parts are dropped; text is trimmed to its limit (see [[Limits]]); a world from before kinds becomes a planet.

**No character, anywhere above a chapter.** A campaign and a story hold no character. See [[Ground rules]].

## Why it's there

It is one plain module with no SillyTavern in it, so the whole structure can be checked by tests in a fraction of a second, and could be carried to another platform unchanged. See [[Why it was rebuilt]].

## Known gaps

- `recap` is kept but nothing fills it.
- There is no function to delete a chapter, or to move a chapter or story somewhere else.
- There is no screen to rename or delete a saved opening.

## Where it lives

`src/model.js`. Tests: `test/model.test.mjs`, `test/chapterList.test.mjs`.

## Related

- [[Storage]]
- [[Chapter list]]
- [[Ids, not names]]
