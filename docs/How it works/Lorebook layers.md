---
tags:
  - dwe/how-it-works
status: on main
since: PR 2
changed: PR XX
updated: 2026-12-13
---
# Lorebook layers

Which lorebooks a chapter uses, and why they stack.

## What it does

A world, a campaign, a story and a character can each have lorebooks attached. A chapter uses all the layers above it, plus the books of whoever is playing:

```mermaid
flowchart TD
    W[The world's books: shared by every campaign in it] --> Ch
    C[The campaign's books: on top] --> Ch
    S[The story's books: on top] --> Ch
    P[The player characters' own books: go with them anywhere] --> Ch
    Ch[What this chapter uses, each book once]
```

On a campaign's and a story's screen, the **Lorebooks** block shows the books it already gets from above, then its own, so you can see the layers.

A book attached at two layers is still used once.

## Why it's there

The layers were agreed between Dazia and the coordinator on 11 Dec 2026: a world's books are shared by every campaign in it; a campaign adds its own; characters carry theirs.

That matches how lore really divides. The geography and history of a world belong to every story told there. A campaign's secrets belong only to that campaign. And a character's own background should follow them into any chapter they play in, in any world.

## How it works

- Each of world, campaign, story and character keeps a plain list of book names: the names SillyTavern has for them, since the books are SillyTavern's own. Nothing owns a book. See [[Lorebook library]].
- When a reply is about to be made, the open chapter's books are gathered in this order: world, campaign, story, then the players. See [[How lore reaches a reply]].
- The Lorebooks tab works the other way round: for each book, it reads every world and every character to find where the book is attached, and shows that as folders and tags.
- A name that SillyTavern has no book for any more is kept, and shown as "Not found in SillyTavern" wherever it is attached, so it can be pointed at the book's new name. It is never dropped silently.

## Rules to keep

- Nothing owns a book.
- A campaign never names a character, here or anywhere. Characters carry their own books.
- A world's file that can't be read is counted and left alone, never guessed at.
- Attaching changes only these lists. Nothing is switched on or off in SillyTavern.

## Waiting on Dazia

- Story links as a third layer were Claude's addition to the agreed world, campaign and character layers.

## Known gaps

- An NPC's book links are stored but not used: only the **player** characters' books go into a chapter, because chapters do not have a cast of NPCs yet.

## Where it lives

`src/lorebookLinks.js`. The blocks on other screens are drawn by `src/lorebookScreens.js`.

## Related

- [[Lorebooks tab]]
- [[Lorebook library]]
- [[Three libraries side by side]]
