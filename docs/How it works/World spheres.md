---
tags:
  - dwe/how-it-works
status: on main
since: PR 10
updated: 2026-12-12
---
# World spheres

How a world's sphere on the [[Worlds screen]] is drawn.

## What it does

A sphere is drawn in code from three things a world keeps:

- its **kind**: planet, city, realm, land or station;
- its **colours**: one of that kind's sets, by name, or none to let the seed pick;
- its **seed**: a number that fixes the shapes.

| Kind | What is drawn |
| --- | --- |
| Planet | A globe seen from space, turning slowly under its clouds. |
| City | A snow globe with a skyline in it, lights that flicker and snow that never settles. |
| Realm | A crystal ball on a cradle, with an island adrift in it under strange lights. |
| Land | A kingdom, an island or a wilderness in a glass ball on a wooden stand, with hills, a river and clouds going over. |
| Station | A ship or a base among the stars, shown in a ball of light over a projector. |

The same seed always gives the same sphere, so a world keeps its face from one visit to the next. **Shuffle** in the world's form picks a new seed.

## Why it's there

Dazia asked for spheres whose look follows the world's type, drawn in code, working on a phone, and light (11 Dec 2026). Drawing in code means:

- no picture files to make, store or load;
- every world looks different without anyone drawing it;
- nothing comes under someone else's licence. See [[Ground rules]].

## How it works

- Each kind has its own small module that returns the drawing as text (SVG), built on shared helpers: a seeded dice, shapes, and the glass.
- A drawing comes back in parts: a back, the scene inside the ball, a few layers that can move, and a front (the glass and the stand).
- **Only whole layers move**: a strip of land turning, cloud drifting, snow falling. They slide, bob or fade as a whole, and nothing inside a layer is redrawn while they do. That is what makes it cheap.
- **Only the middle sphere moves.** Spheres at the sides are still, and far ones are plain balls until the row brings them near.
- Measured: no script, style or layout time while the row is still; on a phone-sized page slowed four times with 40 worlds, eight swipes with no frame over 34 milliseconds.

## Rules to keep

- No filters or blurs inside a sphere, nothing that redraws per frame, nothing moving on the side spheres.
- A sphere's colours are its picture's own, written beside the shapes. They do not change with the accent. (The rule that no colour is written outside `theme.css` is about the style sheets.)
- Each sphere on a page gets its own short id for its gradients, so two never share one.
- A new kind is three things: a word in the list of kinds, a module for its drawing, and a line that names it. A test checks the lists match.

## Known gaps

- A world cannot have its own picture inside its sphere.
- The sphere is only shown on the Worlds screen, not small on the world's own screen.

## Where it lives

`src/worldLooks.js` (puts a sphere together), `src/orbs/draw.js` (shared helpers), `src/orbs/planet.js`, `src/orbs/city.js`, `src/orbs/realm.js`, `src/orbs/land.js`, `src/orbs/station.js`, `worlds.css` (what moves). The kinds are listed in `src/model.js`. Tests: `test/worldLooks.test.mjs`.

## Related

- [[Worlds screen]]
- [[Campaign symbols]]
