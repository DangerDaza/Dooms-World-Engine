---
tags:
  - dwe/screen
status: on main
since: step 2a
aliases:
  - Characters tab
  - Character Workshop
changed: PR 17
updated: 2026-12-12
---
# Workshop

The **Characters** tab: every character, player or NPC, in one library that every world draws on.

![[workshop-list-desktop.webp]]

## What it does

**The list.** Player characters first, then NPCs, each by name. Buttons: **New player character**, **New NPC**, **Stat list**, and **Import from DES**.

**A character's page** has a strip of tiles at the top and six tabs under it.

**The strip:** Base, and one tile for each campaign that has its own version of the character. Every tab shows and edits the version whose tile is lit. It has its own page: [[Campaign versions]].

**Identity:**

![[workshop-identity-desktop.webp]]

- Name, kind (player character or NPC), pronouns, and "also known as" (other names they go by, which Cast Chat also recognises).
- **Description:** who they are. For a player character, the AI is told this.
- **Appearance:** how they look, for pictures of them.
- **Colours:** their dialogue colour, and whether their lines in [[Cast Chat]] are filled, with which fill and ink colour.
- **Portrait:** pick a picture file. It is shrunk to at most 1,024 pixels on its long side.
- **Delete character**, which asks first and removes their pictures too.
- For a character brought over from DES, a section **Brought over from DES** shows the relationship text and lorebook link that came with them.

**Personality:** a short description of how they are, and quotes, things they would say. The narrator is reminded of both while the character is in the scene. It has its own page: [[Personality tab]].

**Expressions:** a picture for each mood. Cast Chat shows the picture that fits the mood of each line.

![[workshop-expressions-desktop.webp]]

There are 28 moods to start with (the same labels SillyTavern's expression pictures use, so pictures made for it fit), and you can add others. Pick several files named after their moods (`joy.png`, `anger.webp`) and each goes to its place.

**Voice:** which voice reads their lines, and a note on how they speak (pace, accent, mood).

![[workshop-voice-desktop.webp]]

**Stats:** a score for each stat, the skills they are practised in, and what they resist well with.

![[workshop-stats-desktop.webp]]

**Lorebooks:** the character's own books, which go with them into any chapter they play in. See [[Lorebook layers]].

**The stat list** (from the list screen, or **Edit the stat list** on a character) is one list for the whole library: each stat with a short name and its skills. **Start with the classic six** fills in a familiar set.

## Why it's there

- **Its own library, not SillyTavern's personas.** Dazia chose on 11 Dec 2026 to build the proper character library first.
- **Outside the worlds.** Dazia asked for characters to be stored outside and parallel to World and Campaign, so every part can use them. See [[Three libraries side by side]].
- **What a character has** follows what Dazia asked to bring from DES's Workshop: the basics, expressions, voice, relationships and stats. Not knives and not LoRAs. See [[Left behind from DES]].
- **The name.** The tab says Characters; the screen's first line calls it the Workshop, and the [[D button]]'s menu says **Workshop**, because that is the word Dazia uses for it.

## How it works

- All characters are kept in one file, each with their versions for campaigns. Pictures are separate files named by the character's id. See [[Character library]] and [[Saved files]].
- A new picture gets a new file name and the old file is removed, so a browser never shows a stale one.
- The stat list is kept with the library, so a character's sheet means the same thing in every world. Stats and skills have ids, so renaming one keeps everyone's scores. See [[Stats]].
- Voices are the 30 stock voices of Google's Gemini text-to-speech, or a voice made elsewhere, kept by its id and label. See [[Voices]].

## Waiting on Dazia

- Whether the tab itself should be renamed from "Characters" to "Workshop". Asked, not answered.
- That "the new workshop" Dazia asked for a way into means this Characters tab. That was Claude's and the coordinator's reading.

## Known gaps

- **An NPC's Identity description is not told to the narrator.** A player character's name, pronouns and description are. An NPC's personality and quotes are, while they are in the scene. A player character's lorebooks go with them into a chapter; an NPC's do not yet.
- "Appearance" is stored but not used by anything yet.
- Voices are stored, but nothing reads aloud yet.
- Stats are stored, but nothing rolls yet.
- Relationships: the text brought over from DES is kept and shown, but there is no editor. Relationships are to be fully overhauled. See [[Coming next]].
- The list is plain rows, and does not show which world or campaign a character belongs to. Picture tiles and sorting are being built. See [[Coming next]].

## Where it lives

`src/characterScreens.js` (the markup), `src/personalityScreens.js` (the Personality tab), `src/versionScreens.js` (the strip of versions), `src/workshop.js` (what the buttons do), `src/library.js`, `src/stats.js`, `src/voices.js`, `src/personality.js` (the data), `src/images.js` (shrinking a picture), `src/store.js` (the file).

## Related

- [[Personality tab]]
- [[Campaign versions]]
- [[Import from DES]]
- [[Character library]]
- [[Cast Chat]]
