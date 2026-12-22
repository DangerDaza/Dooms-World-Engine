---
tags:
  - dwe/how-it-works
status: on main
since: PR 1
changed: PR 70
updated: 2026-12-22
---
# Storage

Where DWE keeps everything, and how it makes sure a save never undoes another.

## What it does

DWE keeps its data as plain files in SillyTavern's user files folder, all starting `dwe-`:

- **One file per world**, holding the world with its campaigns, stories and chapter records.
- **One file for all characters.**
- **No file for lorebooks.** They are SillyTavern's own books; a world, campaign, story or character keeps only the names of the ones it uses. See [[Lorebook library]].
- **One picture file** for each portrait and each mood picture.
- **One file per campaign for what is carried** there, written the first time something is. See [[Items]].

SillyTavern's settings hold only a **short list of worlds** (also kept in `dwe-worlds.json`, so every device sees a world another made) (id, name, counts, last change, and how the sphere is drawn) plus DWE's few switches. See [[Saved files]] and [[Settings keys]].

Chat messages are not DWE's to keep: a chapter's chat is an ordinary SillyTavern chat file. See [[Stage card]].

## Why it's there

Dazia asked for it directly on 10 Dec 2026: worlds must use a new storage system, not DES's way of storing worlds. Each world in its own file, and the settings keep a short list.

DES kept worlds inside the extension's settings. That one settings file is loaded on every start and saved on every change, so it grew slow, and a single bad write could damage everything at once. It also led to stores being swapped in and out as you moved between worlds.

With one file per world:

- the Worlds screen opens instantly, because it reads only the short list;
- a damaged file costs one world, not all of them;
- a world can be backed up or moved by copying one file. (To take its characters, lorebooks and chats along too, see [[World file]].)

## How it works

**The short list.** Each world's line holds enough for the [[Worlds screen]] to draw it without opening its file. When a world is saved, its file is written first and its line second, so the list never names a world that has no file. When a world is deleted, its line goes first and its file second.

**Cleaning on the way in.** Every file is cleaned as it is loaded: anything malformed is dropped, and missing parts get safe defaults. That is also how an older file gains a new field. See [[Ids, not names]].

**Saves in order.** Two parts of the app can save the same world: the screen you are on, and a chapter being played (which notes when it was last played). All saves and updates of worlds run one after another, in the order they were asked for, so neither undoes the other.

- A screen saves its own copy of the world.
- Anything that changes a world away from the screen showing it makes its change to the world as it is on disk at that moment, not to an old copy.

**Saves across devices.** Every save reads the file again first, and when another device changed it meanwhile, merges the two rather than writing over it. The last few versions of each world and of the character file are kept. See [[Saves across devices]].

**A missing file is not an error; an unreadable one is.** A character library with no file yet is an empty library. A file that exists but cannot be read is an error, so a bad read is never saved over the real thing.

**The "disk".** The code that reads and writes files is behind one small object with three jobs: read, write, remove. In SillyTavern it uses SillyTavern's file routes. In tests it is a pretend disk in memory, so the same storage code is tested without a browser.

## Rules to keep

- File names may only use letters, digits, `_`, `-` and `.`. SillyTavern refuses anything else.
- All files are flat (no folders) and start `dwe-`.
- A new picture gets a new file name and the old file is removed, so caches never show a stale one.
- A new field is added in the loader's cleaning function, with a safe default.

## Known gaps

- Deleting a world or a story leaves its chapters' chat files in SillyTavern.
- A world can be saved as one file with everything it uses ([[Export and import a world]]). There is no backup of everything at once: settings, and characters and lorebooks no world uses, can only be copied by hand.

## Where it lives

`src/store.js` (worlds, the short list, the character file, the disks), `src/lorebookStore.js` (SillyTavern's lorebooks, read and written through SillyTavern), `src/model.js` and `src/library.js` (the cleaning).

## Related

- [[Saved files]]
- [[Saves across devices]]
- [[World file]]
- [[Worlds model]]
- [[Character library]]
- [[Lorebook library]]
