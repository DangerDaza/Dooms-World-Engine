---
tags:
  - dwe/screen
status: on main
since: PR 10
changed: PR 23
updated: 2026-12-12
---
# Worlds screen

The first screen: a row of spheres, one for each world.

![[worlds-desktop.webp]]

## What it does

- Each world is a sphere drawn from its **kind**: a planet is a globe seen from space, a city is a snow globe with a skyline inside, a realm is a crystal ball with a floating island, a land is hills and a castle in a glass ball on a wooden stand, a station is a wheel station in a ball of light over a projector.
- The sphere in the middle is the one you are looking at. It is larger, and it moves gently: a planet turns under its clouds, snow falls in the city.
- Under the row, a panel for the middle world: how many campaigns, stories and chapters it holds, when it last changed, and **Open**, **Edit**, **Export**, **Delete**.
- A click on the middle sphere opens the world. A click on one at the side brings it to the middle first.
- To move along the row: the arrows at the sides, a swipe, the arrow keys, Home and End, or the mouse wheel.
- The first place in the row is an empty sphere with a plus: **New world**. There is also a **+ New world** button under the panel.
- **Export** saves the middle world as one file, with its characters and lorebooks. **Import a world**, beside **+ New world**, brings such a file in. See [[Export and import a world]].
- **Copy from DES**, beside it, opens the screen that copies your worlds, characters and the rest over from Doom's Enhancement Suite. See [[Copy from DES]].

**Making or editing a world** opens a form in the panel: its name, what kind of place it is, its colours, and **Shuffle**, which gives the same kind a new shape. The sphere above changes as you choose.

![[worlds-edit-desktop.webp]]

Each kind has its own sets of colours:

| Kind | Colours |
| --- | --- |
| Planet | Green, Desert, Ice, Ocean, Volcanic, Alien, Gas giant |
| City | Neon, Amber, Acid, Crimson, Gaslight, Frost |
| Realm | Arcane, Fae, Dawn, Infernal, Frost, Shadow |
| Land | Meadow, Autumn, Winter, Dusk, Desert, Moonlit |
| Station | Deep space, Nebula, Red dwarf, Ice giant, Void |

**Deleting a world** asks first. It removes the world with its campaigns, stories and chapter records. Characters, lorebooks and the chapters' chat files in SillyTavern are left.

On a phone the row swipes, and the panel sits under it:

![[worlds-phone.webp]]

## Why it's there

Dazia asked for it on 11 Dec 2026: the Worlds page as an animated, scrolling row of spheres, one per world, with arrows at the sides; a world need not be a planet, and its look should follow its type, "a glass snow globe for a city", Night City with a neon skyline inside; clicking a sphere opens its campaigns; drawn in code, working on a phone, and light.

The world comes first in DWE, so the first screen should feel like choosing a place, not reading a list.

Planet, city and realm were Dazia's kinds. Claude proposed land and station, and Dazia agreed: "Those are good additions, yes."

## How it works

- A world keeps its kind, its colours and a **seed** (a number that fixes its shapes). The same three are kept on the world's line in the short list, so this screen draws every sphere without opening a single world file. See [[Storage]].
- Each sphere is drawn in code, once. See [[World spheres]].
- The row is kept on the page between redraws; only the panel under it is replaced. So the row never jumps when a form opens.
- Spheres far from the middle are plain balls until the row brings them near, and only the middle sphere moves. A still row costs the page nothing.
- A world saved before kinds existed shows as a planet, with shapes worked out from its id.

## Rules to keep

- Only whole layers of a sphere move, and only on the middle sphere. No blurs or filters inside a sphere, nothing redrawn every frame, nothing moving at the sides. That is what keeps it light on a phone.
- The button on each sphere keeps the class `dwe-item-open`. Tests and the picture tool find a world by it.

## Waiting on Dazia

- The sets of colours for each kind, and the **Shuffle** button, are Claude's additions.
- What each kind looks like (the realm as a crystal ball with an island, the land on a wooden stand, the station over a projector) is Claude's design.
- The empty **New world** sphere as the first place in the row, and the panel with Open, Edit and Delete under it.

## Known gaps

- A swipe that starts exactly on an arrow button does not move the row.
- Kind and colours can only be changed from this screen's Edit, not from inside the world.
- Not tried on a real phone or in Safari. See [[Not tried for real yet]].

## Where it lives

`src/worldScreens.js` (the markup), `src/worldsView.js` (the only file that touches the row on the page), `worlds.css`, `src/worldLooks.js` and `src/orbs/` (the drawings).

## Related

- [[World spheres]]
- [[Campaign cards]]
- [[Export and import a world]]
- [[World, Campaign, Story, Chapter]]
