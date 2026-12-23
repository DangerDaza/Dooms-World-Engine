---
tags:
  - dwe/how-it-works
status: on main
since: PR 6
updated: 2026-12-14
---
# Theme and accent

DWE's look: a dark theme of its own, with every colour kept in one place.

## What it does

- Every screen, phone and desktop, wears DWE's own dark theme. It does not change with SillyTavern's theme. Only the text size follows SillyTavern's setting.
- **Settings > Look > Accent colour** swaps the colour of the main buttons and highlights between **gold** (the default), **crimson** and **violet-blue**.
- The **Alpha** tag sits beside the name in the top bar.

## Why it's there

Dazia asked for it by voice on 11 Dec 2026. The first, bare look was, in their words, bad; they wanted "dark, clean", and:

> [!quote] Dazia, 11 Dec 2026
> "set up to be edited later with actual themes. So, like, use variables for colors."

Shown the three accents, Dazia said: "Add an option for all 3 I won't know till I look at it." So all three can be tried in Settings.

Not following SillyTavern's theme is deliberate: DWE should look like itself whatever SillyTavern is wearing, and a SillyTavern theme made for its own screens cannot be trusted to suit DWE's.

## How it works

**One file holds every colour.** `theme.css` has one block of named variables: the page from back to front (background, bars, cards, buttons, boxes, lines), the words (text, muted, faint), the signals (danger, good, info), reading (code, emphasis), Doom Scroll's own colours, and the fonts and corner sizes. Every other style sheet only refers to those names. A test fails if a colour is written anywhere else, or if a variable is used that nothing sets.

**The accent** is a word written on the page (gold, crimson or violet). Each accent is a small block in `theme.css` that sets the same eight variables. The choice is saved with the settings, and written on the page at the start and on every change.

**A further theme** would be one more block that sets the theme's variables under its own name. Nothing sets a theme name yet, and there is no theme picker.

**Three things are not the theme's:**

- A character's own colours come from the [[Workshop]].
- Doom Scroll's colours hold DES's values, so its look stays as Dazia made it. See [[Doom Scroll]].
- A world's sphere has its picture's own colours. See [[World spheres]].

**SillyTavern's styles leak in.** Its page-wide styles still reach DWE's screens: a shadow on every word, its own tick boxes, hidden file inputs, and more. DWE undoes each one. Tick boxes and radio buttons are drawn by DWE's own rules.

## Rules to keep

- No colour is written anywhere but `theme.css`.
- A colour with a new job gets a new variable in the theme's block, with a comment saying what it is for.
- A new style sheet is brought in by `style.css` beside the others and named in the three lists the tests use. Its rules start with its screen's own class.
- A new accent is a block in `theme.css` and a line in `src/accent.js`.
- The theme block and every accent block must name all three of: the app, the Chapter button and the D button.
- Look at a new kind of element inside a real SillyTavern, not only the stand-in page: the stand-in never shows the leaks.
- Characters outside plain ASCII in a style sheet's `content` are written as escapes, because the sheet can be served without a charset.

## Waiting on Dazia

- Gold as the default accent was Claude's recommendation. Which stays the default, and whether all three stay, is Dazia's to say after trying them.
- The top bar's design, lists drawn as cards, and DWE's own tick boxes and radio buttons.

## Known gaps

- No theme picker, and only the one theme.
- Not tried in your own SillyTavern or on a real phone. See [[Not tried for real yet]].

## Where it lives

`theme.css` (every colour), `style.css` (the screens with no sheet of their own; brings in the others), `chapter.css`, `chapter-list.css`, `campaigns.css`, `worlds.css`, `lore.css`, `src/accent.js`. The test: `test/theme.test.mjs`.

## Related

- [[Settings]]
- [[Picture tool]]
