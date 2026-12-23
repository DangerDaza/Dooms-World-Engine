---
tags:
  - dwe/how-it-works
status: on main
since: step 2a
changed: PR 46
updated: 2026-12-14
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
| appearance | How they look, for pictures of them. A generated portrait is drawn from it. See [[Image generation]]. |
| loras | The LoRAs a picture of them is made with: a name and a strength each, up to 12. They keep a face the same from one picture to the next. |
| color | Their dialogue colour in [[Doom Scroll]]. |
| bubble | Whether their lines are filled, and with which fill and ink colour. (The old word is still the field's name. See [[Glossary]].) |
| portrait | The file name of their picture. |
| expressions | Mood pictures: a file name for each mood. |
| voice | Which voice reads their lines. See [[Voices]]. |
| stats | Their sheet. See [[Stats]]. |
| lorebooks | Their own books. See [[Lorebook layers]]. |
| imported | What came with a character brought over from DES, kept as it was. |
| versions | Their versions for campaigns, one for a campaign at most. Each names its campaign and world, and has its own description, personality, quotes, appearance, LoRAs, portrait, mood pictures and voice. See [[Campaign versions]]. |

The fields above are the character's **Base**. Everything not listed under `versions` (name, kind, aliases, pronouns, colours, stats, lorebooks) is the same in every version.

The library also holds the **stat list**, once, for every character.

## Why it's there

- One library beside the worlds, so any world can use any character. See [[Three libraries side by side]].
- Kept in DWE's own file, not as SillyTavern personas or character cards. Dazia chose that on 11 Dec 2026. A SillyTavern card is one character with one chat list; DWE's characters are a cast that appears across many chats.

## How it works

- **Empty colours mean "work it out".** A character with no dialogue colour gets a steady colour worked out from their name. An empty fill colour uses the dialogue colour; an empty ink colour is worked out from the fill.
- **Pictures are files of their own**, named by the character's id and a version number. Only files that belong to that character are accepted.
- **Moods** start from the 28 labels SillyTavern's expression pictures use, and a character can have others. A mood's label is stored in a plain form: "Smug Grin" becomes `smug_grin`.
- **`imported`** holds what DES had that DWE has no home for yet: the relationship text (and the relationship with each player character), and the name of the lorebook DES linked. It also holds the key that lets a second import recognise the character, and whether pictures are still waiting to be copied. See [[Copy from DES]].
- **A campaign's view.** Anything that needs a character as one campaign has them asks for that view: the campaign's version laid over the shared fields, or Base when there is none. The stored library is never changed to show a version, and a view cannot be saved. See [[Campaign versions]].
- Deleting a character removes their picture files as well, every version's, and their memory.
- **What a character remembers is not on their record.** It is a file of its own beside the library, so the library stays small and memory never writes it. See [[Canon memory]] and [[Memory tab]].

## Rules to keep

- A character's own colours come from the Workshop and are not the theme's.
- Saved files still call the fill settings `bubble`. Leave it: a rename would need everyone's saved files converted.

## Known gaps

- A player character's name, pronouns and description reach the narrator, and any character's personality and quotes do while they are in the scene. An NPC's description is stored and not yet used. Anyone's appearance is used for pictures of them, and is not told to the narrator.
- The relationship text under `imported` is only a stand-in now. Relationships are kept by memory and edited on the [[Memory tab]].

## Where it lives

`src/library.js`, and `src/versions.js` for a campaign's view. Saved by `src/store.js` (`makeLibraryStore`). Tests: `test/library.test.mjs`, `test/workshop.test.mjs`, `test/versions.test.mjs`.

## Related

- [[Workshop]]
- [[Campaign versions]]
- [[Saved files]]
- [[Who is in the scene]]
- [[Personality tab]]
- [[Memory tab]]
- [[How a picture is made]]
