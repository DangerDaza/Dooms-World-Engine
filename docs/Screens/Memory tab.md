---
tags:
  - dwe/screen
status: on main
since: PR 31
updated: 2026-12-12
---
# Memory tab

A tab on every character for what they carry with them: what has happened to them, and how they stand with other characters. Memory adds to it while you play, and you can change any of it by hand.

![[workshop-memory-desktop.webp]]

## What it does

Open a character in the [[Workshop]] and pick **Memory**, the last tab.

- **A block for each campaign** the character has a history in, named with its world and campaign. Every story in that campaign shares the block. Another campaign has its own.
- **Their past:** lasting facts, a sentence each. Under each one, the story and chapter it came from, or "written by you".
- **With other characters:** for each character they have dealt with, how they stand with them **now**, and what has happened between the two.
- **Change** opens a line in a box. **Delete** asks first.
- **+ Add a fact**, **+ Add something that happened between them** and **+ Add a relationship** write your own. A relationship can be added with anyone else in the Workshop.
- **Delete all of this** takes out everything they remember of one character in that campaign, after asking.
- **+ Start their history in a campaign** adds a block for a campaign they have not been in yet, with a first fact.
- Emptying the "now" box and saving takes away how they stand, and leaves what happened between them.

Everything on the tab is told to the narrator whenever the character is in the scene. See [[Canon memory]] for what is told and when.

**A relationship has two sides.** This tab shows this character's side. The other character's view is on their own tab.

**Text from DES.** A character brought over with [[Import from DES]] may have relationship text from there. It is shown, marked "Brought over from DES", and used until memory or you write how they stand now. DES kept that text for each campaign's version of a character too. In a campaign's block, the text of that campaign's version is used first, and the character's own only where the version says nothing.

## Why it's there

> [!quote] Dazia, 12 Dec 2026
> "I want the facts of the relationships to be stored with the characters and loaded when they're in the scene"

> [!quote] Dazia, 12 Dec 2026
> "I would like facts also stored with characters. That way if you take them into another story they still keep their history"

Asked whether that history should follow a character into every campaign, Dazia chose to **keep campaigns apart** (12 Dec 2026). So the tab has a block for each campaign.

Memory writes by itself, so there has to be a place to see everything it has written about someone, not only the latest, and to put it right. The [[Memory panel]] shows the last few updates; this tab shows all of it.

It is also the first editor relationships have had in DWE.

## How it works

- A character's memory is a file of their own, beside the character library, not inside it. A character with no memory has no file. See [[Saved files]].
- Every change is saved at once. There is no Save button for the tab as a whole.
- While the tab is open and nothing on it is being edited, it picks up what a memory update writes meanwhile.
- Deleting a character deletes their memory with them.
- Memory belongs to the character, not to one version of them. The strip of [[Campaign versions]] above the tabs changes nothing here: the tab shows every campaign's block whichever version is lit.

## Rules to keep

- A character's memory is keyed by ids: the character's, the campaign's, the other character's. Never by names. See [[Ids, not names]].
- Deleting asks first.
- The tab only writes through the memory store, one change after another, so it and a memory update never write over each other.
- Nothing here ties a campaign to a character. A block appears because something happened there, and can be emptied.

## Waiting on Dazia

- **Relationships are one-sided,** each kept with the character whose view it is.
- **A fact is one sentence, up to 240 characters;** how two stand, up to 320.
- **DES's relationship text stands in** until something newer is written, and is never copied into memory by itself.

## Known gaps

- Not tried in your own SillyTavern or on a real phone. See [[Not tried for real yet]].
- A block for a campaign that has since been deleted stays, under the name it had.
- What a character remembers of someone who was deleted from the Workshop stays, under "Someone no longer in the Workshop", until you delete it here. It is never told to the narrator.
- A block cannot be moved or copied to another campaign.
- The tab does not narrow to the campaign whose version is lit in the strip above. It always shows every campaign's block.
- The characters you play have a tab too. Their past is told to the narrator; their side of a relationship is kept and shown, and never told.

## Where it lives

`src/memoryScreens.js` (the tab's markup), `src/memoryActions.js` (what its buttons do), `src/memory.js` (facts, relationships and the blocks for each campaign), `src/memoryStore.js` (the file), `src/characterScreens.js` (the tab on a character's page), `memory.css` (its look).

## Related

- [[Canon memory]]
- [[Memory panel]]
- [[Campaign versions]]
- [[Workshop]]
- [[Character library]]
- [[Personality tab]]
