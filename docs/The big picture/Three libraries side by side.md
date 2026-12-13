---
tags:
  - dwe/big-picture
status: on main
changed: PR 17
updated: 2026-12-13
---
# Three libraries side by side

DWE keeps three kinds of thing, each in its own library:

1. **Worlds**, with their campaigns, stories and chapters. Shown on the [[Worlds screen]].
2. **Characters**, player characters and NPCs. Shown in the [[Workshop]].
3. **Lorebooks**, books of entries the AI is told when they matter. Shown on the [[Lorebooks tab]]. These are SillyTavern's own lorebooks: DWE keeps no copies, only which places use which book.

They sit beside each other. A world does not contain characters or lorebooks. Instead, each part of a world points at the ones it uses: a character by id, a lorebook by its name in SillyTavern.

```mermaid
flowchart LR
    subgraph Worlds
      W[World] --> C[Campaign] --> S[Story] --> Ch[Chapter]
    end
    subgraph Characters
      P[Player characters and NPCs]
    end
    subgraph Lorebooks
      B[Books of entries]
    end
    W -. uses .-> B
    C -. uses .-> B
    S -. uses .-> B
    P -. carries .-> B
    Ch -. played by .-> P
    P -. has a version for .-> C
```

## Why nothing owns anything

In DES a character or a lorebook belonged to one place, and using it somewhere else meant copies and special cases. Dazia asked for the opposite when the Workshop was rebuilt (11 Dec 2026): characters stored outside and parallel to World and Campaign, so every part can use them. Lorebooks were to sit parallel to worlds in the same way.

On 13 Dec 2026 Dazia chose to have the lorebook library be SillyTavern's own books, linked by name, and not copies kept by DWE. The library is still beside the worlds and still owned by nothing; it simply lives in SillyTavern. See [[Lorebook library]].

So:

- One character can play in any world.
- One lorebook can be attached to several worlds, campaigns, stories and characters at once.
- Deleting a world never deletes a character or a book.

## What points at what

| This | Points at | For |
| --- | --- | --- |
| A world, a campaign, a story | lorebooks | The books every chapter under it uses. See [[Lorebook layers]]. |
| A character | lorebooks | Their own books, which go with them into any chapter they play in. |
| A chapter | player characters | Who plays it, picked when it starts. See [[Starting a chapter]]. |
| A character | campaigns | The campaigns it has its own version for. That is how a character belongs to a campaign, and to its world. See [[Campaign versions]]. |

A campaign never names a character. The link to a campaign is the character's own, and a campaign needs none to be played. See [[World, Campaign, Story, Chapter]].

## What happens when something is removed

- **A lorebook is deleted** on the Lorebooks tab: it is removed from SillyTavern (after asking), and whatever it was attached to stops using it.
- **A lorebook is renamed or deleted in SillyTavern's own editor:** the places that used it keep its old name and show it as "Not found in SillyTavern", until the link is pointed at another book or taken away. Chapters play without it meanwhile.
- **A character is deleted:** chapters that named them simply stop showing that name. The chapter's chat is not touched.
- **A campaign is deleted:** a character's version for it stays on the character, marked as for a campaign that was deleted, until it is removed in the Workshop.
- **A world is deleted:** its campaigns, stories and chapter records go with it. Characters and lorebooks stay. The chapters' chat files stay in SillyTavern.

## Related

- [[Storage]]
- [[Character library]]
- [[Campaign versions]]
- [[Lorebook library]]
