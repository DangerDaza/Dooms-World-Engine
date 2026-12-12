---
tags:
  - dwe/how-it-works
status: on main
since: PR 9
updated: 2026-12-12
---
# Campaign symbols

The small line drawings a campaign carries on its card.

## What it does

When you make or edit a campaign, you pick a symbol from a grid. There are 52, in the order the picker shows them: adventure first, then the dark, the everyday and the far future.

Banner, Sword, Crossed swords, Shield, Bow, Crown, Castle, Magic, Potion, Scroll, Book, Quill, Chalice, Gem, Key, Dice, Map, Compass, Camp, Mountain, Forest, Paw, Claws, Anchor, Ship, Fire, Sun, Moon, Star, Snow, Skull, Ghost, Grave, Candle, Drop, Eye, Mask, Magnifying glass, Heart, Music, Hourglass, Briefcase, City, Crosshair, Gear, Chip, Lightning, Atom, Radiation, Rocket, Planet, Saucer.

A campaign with no symbol picked shows the plain banner.

## Why it's there

Dazia asked for a symbol at the top of each campaign card, picked from a set of icons for now, with their own picture to come later (11 Dec 2026). See [[Campaign cards]].

**Why they were drawn for the project.** Every symbol was drawn for DWE on a 24 by 24 grid. None is taken from an icon set. An icon set comes with its own licence; these come under this repository's licence and nothing else. It is the same reason as "fresh code only". See [[Ground rules]].

## How it works

- A symbol is drawn in the colour of the words round it, so the theme colours it.
- A campaign keeps only the symbol's **id**. So a drawing can be redone without touching anyone's saved files.
- The data only checks that an id is shaped like one. It needs no list of drawings; the screens show the plain banner for an id they do not have.

## Rules to keep

- None may come from an icon set.
- Never rename or reuse an id. A file that holds an id the list no longer has shows the plain banner.

## Waiting on Dazia

- That the symbols were drawn, not taken from a set, and which 52 there are.

## Known gaps

- Your own picture on a card is not built.

## Where it lives

`src/icons.js`. Tests: `test/campaigns.test.mjs`.

## Related

- [[Campaign cards]]
- [[World spheres]]
