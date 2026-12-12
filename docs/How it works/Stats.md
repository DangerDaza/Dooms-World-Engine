---
tags:
  - dwe/how-it-works
status: on main
since: step 2 (the Workshop)
changed: PR 23
updated: 2026-12-12
---
# Stats

The stat list, and each character's sheet on it. The [[Dice]] roll on them.

## What it does

**The stat list** is kept once, with the character library. Each stat (attribute) has a name, a short form such as STR, and its skills. Up to 20 stats, each with up to 24 skills. **Start with the classic six** fills in Strength, Dexterity, Constitution, Intelligence, Wisdom and Charisma with their usual skills.

**A character's sheet** holds:

- a **score** for each stat, from 1 to 30. 10 is the middle;
- the **skills** they are practised in;
- the stats they **resist well with** (saves).

The Workshop shows the bonus a score gives: 10 is +0, and every two points is one more.

## Why it's there

Dazia asked for stats to come across from DES's Workshop (11 Dec 2026). They are stored so that characters brought over keep their sheets, and so that the dice have something to read: a roll adds the bonus of the stat's score, and the practised bonus for a skill the character is practised in or a stat they resist well with. See [[Dice]].

## How it works

- The list is kept **once for the whole library**, so a sheet means the same thing in every world.
- Stats and skills have ids. A sheet points at those, so renaming a stat or a skill keeps everyone's scores.
- Removing a stat or a skill from the list takes it off every sheet.
- A score of 10 is not stored, to keep files small.
- A stat brought over from DES remembers where it came from, so a second import finds it again and does not make a duplicate.

## Known gaps

- Scores are not told to the narrator. It is given the names of the stats and skills, so it can call for a roll; the numbers stay with the dice.
- There is one stat list for everything. A different list per world is not possible.

## Where it lives

`src/stats.js`. Shown by `src/characterScreens.js`, changed by `src/workshop.js`.

## Related

- [[Workshop]]
- [[Character library]]
- [[Dice]]
