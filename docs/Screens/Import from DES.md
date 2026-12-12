---
tags:
  - dwe/screen
status: on main
since: step 2 (the Workshop)
changed: PR 31
updated: 2026-12-12
---
# Import from DES

Copies your Workshop characters over from Doom's Enhancement Suite. Nothing in DES is changed.

![[import-from-des-desktop.webp]]

## What it does

From the Workshop's list, **Import from DES** opens a screen that says how many characters it found in DES and what will come across, with one button to run it.

**What comes across:**

- Name, aliases, pronouns, description, appearance, dialogue and fill colours. Example lines become quotes on the [[Personality tab]], one to a line.
- The portrait and every mood picture, copied into DWE's own files.
- The voice and its delivery note, and stats with their skills.
- Relationships and the lorebook link, kept as they were. The relationship text is shown on the character's [[Memory tab]] and stands in for how two characters stand until memory or you write something newer.

- **Campaign versions.** DES's version of a character for every campaign becomes their Base. Each DES campaign's own version becomes their version for a campaign here. See [[Campaign versions]].

**Which campaign is which.** DES's campaigns are not DWE's. So when DES has campaign versions, the screen lists each DES campaign with how many versions it has, and a box to pick the campaign here that it is. A campaign with the same name is suggested. One left on "Leave these behind for now" is skipped, and its versions can be brought on a later run. With players' own cards, DES's newer builds kept a version per campaign too, and those come over the same way.

**What is left behind:** knives, LoRAs, linked personas, and "played on these cards".

**Running it again is safe.** Characters already brought over are kept as they are, and so is a version already here: the import never writes over one. A character brought over earlier gets the versions they are still missing. If the import was cut short (a closed tab, a locked phone), the next run carries on: characters whose pictures were not copied yet get them then.

**Colours.** DES keeps dialogue colours with each chat. Open a chat that has those characters before importing. Running the import again from another chat fills in colours still missing and changes nothing else.

## Why it's there

Dazia had hundreds of characters in DES's Workshop and asked for a one-time **Import from DES** when the Workshop was rebuilt (11 Dec 2026): re-runnable, with no write-back. And later, on 12 Dec 2026, in their own words: copy, never move; DES left untouched.

## How it works

- DES and DWE must be installed in the same SillyTavern. The import reads DES's saved settings there. It reads DES's **data**, never its code, and never writes to it.
- Each character brought over remembers where it came from (a key), so a second import knows it is already here.
- Pictures are fetched one by one and saved as DWE's own files, so DWE never depends on DES's files. While they copy, the screen is kept awake where the browser allows.
- The relationship text and the lorebook link ride along under the character's `imported` field. See [[Character library]].
- DES kept one campaign's versions in its everyday stores and Base tucked away behind them, swapping the two whenever the campaign changed. The import reads both places, so Base and every version come out right whichever campaign DES had picked.
- A version shows the same picture file as Base when DES used the same picture for both, and a file of its own when it did not. It starts with the character's mood pictures, since DES kept one set for all versions.

## Rules to keep

- The import only reads DES. It must never write to DES's settings or files.

## Known gaps

- A DES campaign's versions come over only once you say which campaign here it is. It is never matched without being asked.
- A version's relationship text is kept with it and shown nowhere yet.
- The lorebook link comes over as the book's name. It becomes a real link when that book is brought over with [[Import from SillyTavern]]: the import then attaches it to the character, and it shows on their Lorebooks tab.
- An import of DES **worlds** (stories, scenes, maps) is researched but not built. See [[Coming next]].

## Where it lives

`src/desImport.js` (reading DES's data and making characters from it), `src/desImportRun.js` (running it and copying pictures), `src/workshop.js` and `src/characterScreens.js` (the screen), `index.js` (reading DES's settings out of SillyTavern).

## Related

- [[Workshop]]
- [[Campaign versions]]
- [[Left behind from DES]]
