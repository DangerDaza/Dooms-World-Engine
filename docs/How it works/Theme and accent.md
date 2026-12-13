---
tags:
  - dwe/how-it-works
status: on main
since: PR 6
changed: PR 39
updated: 2026-12-13
---
# Theme and accent

DWE's look: one dark design of its own for Windows and Android, with every colour kept in one place and its two typefaces shipped with it.

## What it does

- Every screen, phone and desktop, wears DWE's own dark theme. It does not change with SillyTavern's theme. Only the text size follows SillyTavern's setting.
- **One look, two screens.** The colours, the type and the corners are the same on a wide screen (Windows) and on a phone (Android, 700 pixels wide or less). Two things change with the screen: what you press is 40 pixels high on a wide screen and 48 on a phone, with slightly rounder corners there; and the four sections are tabs in the top bar on a wide screen and a bar along the bottom on a phone. See [[Getting around]].
- **Its own typefaces.** The words are set in Inter and the titles (a screen's title, the name in the top bar, a chapter's title, a panel's heading) in Space Grotesk. Both ship inside the extension, so every computer and phone shows the same letters, and nothing is fetched from anywhere else.
- **Every picture of a character is one shape:** 4 wide by 5 high, cut from the top of the file so the face stays in. That holds for the Workshop's tiles, a character's own page, mood pictures, version tiles, Cast View's cards and Cast Chat's lines.
- **Settings > Accent colour** swaps the colour of the main buttons and highlights between **gold** (the default), **crimson** and **violet-blue**.
- The **Alpha** tag sits beside the name in the top bar.

## Why it's there

Dazia asked for it by voice on 11 Dec 2026. The first, bare look was, in their words, bad; they wanted "dark, clean", and:

> [!quote] Dazia, 11 Dec 2026
> "set up to be edited later with actual themes. So, like, use variables for colors."

Shown the three accents, Dazia said: "Add an option for all 3 I won't know till I look at it." So all three can be tried in Settings.

On 13 Dec 2026 Dazia asked for the look to be made one design:

> [!quote] Dazia, 13 Dec 2026
> "We need a consistant UI design that is sleek and build for both Andriod and Windows for dooms world engine. it needs to have a default dark mode, and it needs to look professional"

A design was drawn for every screen on a canvas, Windows and Android side by side, and Dazia said "ok apply it". Asked how far the first pass should go, they chose the look and the phone's navigation; each screen's own layout follows in later passes (see [[Coming next]]). Asked about the type and the pictures, they said: "4:5, bundle fonts, all screens please".

Not following SillyTavern's theme is deliberate: DWE should look like itself whatever SillyTavern is wearing, and a SillyTavern theme made for its own screens cannot be trusted to suit DWE's.

## How it works

**One file holds every colour.** `theme.css` has one block of named variables: the page from back to front (background, bars, cards, buttons, boxes, lines), the words (text, muted, faint), the signals (danger, good, info), reading (code, emphasis), Cast Chat's own colours, and the fonts and corner sizes (cards 12, buttons and boxes 8, the same on a phone 10, small tags 4). Every other style sheet only refers to those names. A test fails if a colour is written anywhere else, or if a variable is used that nothing sets.

**The accent** is a word written on the page (gold, crimson or violet). Each accent is a small block in `theme.css` that sets the same eight variables. The choice is saved with the settings, and written on the page at the start and on every change.

**The typefaces** are files in the `fonts` folder, named to the page by `fonts.css`. Each file holds one script (Latin, Cyrillic, Greek, Vietnamese) and says which letters it covers, so the browser fetches a file only when a letter of that script is on the page: a chat in English fetches two or three small files. Inter comes upright and leaning, because narration is set leaning. The names the page knows them by start with "Dwe", so a font of the same name on the computer, or one SillyTavern or another extension brings, is never mistaken for them. Until a file has arrived, the computer's own font stands in. Both typefaces are under the SIL Open Font License, which lets them ship with other software as long as their licence comes along; the two licence texts sit beside the files. They are the only thing in DWE that is not under DWE's own licence.

**The sizes that change with the screen** are two variables `style.css` sets on the app: how tall a button or a box is, and how much room the phone's bottom bar takes. Everything that must clear the bar is placed from the second one.

**A further theme** would be one more block that sets the theme's variables under its own name. Nothing sets a theme name yet, and there is no theme picker.

**Three things are not the theme's:**

- A character's own colours come from the [[Workshop]].
- Cast Chat's colours hold DES's values, so its look stays as Dazia made it. See [[Cast Chat]].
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
- A picture of a character is 4 wide by 5 high and cut from the top, wherever it is shown.
- A button or a box takes its height from the app's control size, so it is right on both screens. Don't write a height for one.
- Nothing is fetched from outside the extension for the look. A typeface added later ships in `fonts` with its licence beside it, and a test checks the folder and `fonts.css` name the same files.

## Waiting on Dazia

- The design's own choices that Dazia saw on the canvas but has not spoken to one by one: the exact greys, 40 and 48 for what is pressed, Inter and Space Grotesk as the two typefaces, and which headings take the title typeface.
- The fonts' licence note was added to DWE's `LICENSE` file, saying the two typefaces are under their own licence. Dazia has not read that wording.
- Gold as the default accent was Claude's recommendation. Which stays the default, and whether all three stay, is Dazia's to say after trying them.
- The top bar's design, lists drawn as cards, and DWE's own tick boxes and radio buttons.

## Known gaps

- No theme picker, and only the one theme.
- Only the look and the phone's bottom bar are applied so far. Each screen's layout is still the one it had; the design's layouts are on [[Coming next]].
- Letters outside Latin, Cyrillic, Greek and Vietnamese (Japanese, Chinese, Korean, Arabic and others) are shown in the computer's own font.
- Not tried in your own SillyTavern or on a real phone. See [[Not tried for real yet]].

## Where it lives

`theme.css` (every colour, the fonts' names, the corner sizes), `fonts.css` and the `fonts` folder (the typefaces and their licences), `style.css` (the screens with no sheet of their own, the sizes that change with the screen; brings in the others), `chapter.css`, `chapter-list.css`, `campaigns.css`, `worlds.css`, `lore.css`, `src/accent.js`. The tests: `test/theme.test.mjs` (colours) and `test/look.browser.test.mjs` (typefaces, sizes, the phone's bar).

## Related

- [[Settings]]
- [[Getting around]]
- [[Cast Chat]]
- [[Picture tool]]
