---
tags:
  - dwe/how-it-works
status: on main
since: step 2a
changed: PR PRNUM
updated: 2026-12-12
---
# Character library

The data behind the [[Workshop]]: every character, in one file.

## What a character keeps

| Field | What it is |
| --- | --- |
| kind | player character or NPC |
| name, aliases, pronouns | Who they are called. Up to 12 aliases. |
| description | Who they are. For a player character, the AI is told this. |
| personality | How they are, in short. Told to the narrator while they are in the scene. See [[Personality tab]]. |
| quotes | Things they would say, up to 40. An older file's example lines (`dialogue`) are read as these. |
| appearance | How they look, for pictures of them. |
| color | Their dialogue colour in [[Cast Chat]]. |
| bubble | Whether their lines are filled, and with which fill and ink colour. (The old word is still the field's name. See [[Glossary]].) |
| portrait | The file name of their picture. |
| expressions | Mood pictures: a file name for each mood. |
| voice | Which voice reads their lines. See [[Voices]]. |
| stats | Their sheet. See [[Stats]]. |
| lorebooks | Their own books. See [[Lorebook layers]]. |
| imported | What came with a character brought over from DES, kept as it was. |

The library also holds the **stat list**, once, for every character.

## Why it's there

- One library beside the worlds, so any world can use any character. See [[Three libraries side by side]].
- Kept in DWE's own file, not as SillyTavern personas or character cards. Dazia chose that on 11 Dec 2026. A SillyTavern card is one character with one chat list; DWE's characters are a cast that appears across many chats.

## How it works

- **Empty colours mean "work it out".** A character with no dialogue colour gets a steady colour worked out from their name. An empty fill colour uses the dialogue colour; an empty ink colour is worked out from the fill.
- **Pictures are files of their own**, named by the character's id and a version number. Only files that belong to that character are accepted.
- **Moods** start from the 28 labels SillyTavern's expression pictures use, and a character can have others. A mood's label is stored in a plain form: "Smug Grin" becomes `smug_grin`.
- **`imported`** holds what DES had that DWE has no home for yet: the relationship text (and the relationship with each player character), and the name of the lorebook DES linked. It also holds the key that lets a second import recognise the character, and whether pictures are still waiting to be copied. See [[Import from DES]].
- Deleting a character removes their picture files as well, and their memory.
- **What a character remembers is not on their record.** It is a file of its own beside the library, so the library stays small and memory never writes it. See [[Canon memory]] and [[Memory tab]].

## Rules to keep

- A character's own colours come from the Workshop and are not the theme's.
- Saved files still call the fill settings `bubble`. Leave it: a rename would need everyone's saved files converted.

## Known gaps

- A player character's name, pronouns and description reach the narrator, and any character's personality and quotes do while they are in the scene. An NPC's description, and anyone's appearance, are stored and not yet used.
- The relationship text under `imported` is only a stand-in now. Relationships are kept by memory and edited on the [[Memory tab]].
- A character has one version for everything. A version for each campaign, as DES had, was asked for on 12 Dec 2026 and is being built. See [[Coming next]].

## Where it lives

`src/library.js`. Saved by `src/store.js` (`makeLibraryStore`). Tests: `test/library.test.mjs`, `test/workshop.test.mjs`.

## Related

- [[Workshop]]
- [[Saved files]]
- [[Who is in the scene]]
- [[Personality tab]]
- [[Memory tab]]
