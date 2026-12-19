---
tags:
  - dwe/how-it-works
status: on main
since: PR 2
changed: PR 56
updated: 2026-12-19
---
# Lorebook layers

Which lorebooks a chapter uses, and why they stack.

## What it does

A world, a campaign, a story and a character can each have lorebooks attached. A chapter uses all the layers above it, plus the books of whoever is playing and of the Workshop characters in the scene:

```mermaid
flowchart TD
    W[The world's books: shared by every campaign in it] --> Ch
    C[The campaign's books: on top] --> Ch
    S[The story's books: on top] --> Ch
    P[The characters' own books: the players', and those of Workshop characters in the scene] --> Ch
    Ch[What this chapter uses, each book once]
```

On a campaign's and a story's screen, the **Lorebooks** block shows the books it already gets from above, then its own, so you can see the layers.

A book attached at two layers is still used once.

A character's books are taken as the chapter's campaign has them. A campaign's version of a character can have books of its own (see [[Campaign versions]]); in that campaign those are used **in place of** Base's, so a book about the character in another campaign stays out. A version with none of its own uses Base's.

## Why it's there

The layers were agreed between Dazia and the coordinator on 11 Dec 2026: a world's books are shared by every campaign in it; a campaign adds its own; characters carry theirs.

That matches how lore really divides. The geography and history of a world belong to every story told there. A campaign's secrets belong only to that campaign. And a character's own background should follow them into any chapter they play in, in any world.

## How it works

- Each of world, campaign, story and character keeps a plain list of book names: the names SillyTavern has for them, since the books are SillyTavern's own. Nothing owns a book. See [[Lorebook library]].
- When a reply is about to be made, the open chapter's books are gathered in this order: world, campaign, story, the players, then the others [[Who is in the scene|in the scene]]. See [[How lore reaches a reply]].
- A version keeps `lorebooks` on itself: nothing (the start, and every version made before this) means Base's; a list, even an empty one, means only those. It is not copied like a version's other fields, so a version never misses a book added to Base later unless it chose its own.
- The Lorebooks tab works the other way round: for each book, it reads every world and every character to find where the book is attached, and shows that as folders and tags.
- A name that SillyTavern has no book for any more is kept, and shown as "Not found in SillyTavern" wherever it is attached, so it can be pointed at the book's new name. It is never dropped silently.

## Rules to keep

- Nothing owns a book.
- A campaign never names a character, here or anywhere. Characters carry their own books.
- A world's file that can't be read is counted and left alone, never guessed at.
- Attaching changes only these lists. Nothing is switched on or off in SillyTavern.

## Waiting on Dazia

- That the characters in the scene bring their books, not only the players, was Claude's choice, made so a version's own book does something for an NPC.
- That a version with books of its own uses **only** those, and none of Base's, was Claude's reading of "in place of"; a version that wants one of Base's too ticks it.
- Story links as a third layer were Claude's addition to the agreed world, campaign and character layers.

## Known gaps

- Only Workshop characters [[Cast View]] has as here bring their books. Someone the narrator only mentioned, or a stranger the Workshop doesn't know, brings none.
- A character's books reach the reply after the narrator first names them in the scene, not on the reply that brings them in, unless the player's own message names them.

## Where it lives

`src/lorebookLinks.js`. The blocks on other screens are drawn by `src/lorebookScreens.js`.

## Related

- [[Lorebooks tab]]
- [[Lorebook library]]
- [[Three libraries side by side]]
