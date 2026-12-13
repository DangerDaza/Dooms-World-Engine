---
tags:
  - dwe/how-it-works
status: on main
since: PR 23
changed: PR XX
updated: 2026-12-13
---
# World file

One file that holds a whole world: what [[Export and import a world]] writes and reads. Its name ends in `.dweworld`.

## What it does

The file is plain text. Each line is one record, complete by itself:

| Line | What it holds |
| --- | --- |
| The first line | That this is a DWE world file, which version of the format, when it was made, the world's name, and the choices it was made with. |
| `world` | The world as its own file holds it: campaigns with their Scene Zero intros, stories with their own intro and their quests, and chapter records. |
| `stats` | The stat list the characters' sheets point at. |
| `lorebook` | One whole lorebook: its name, and its contents as SillyTavern's own file has them, read from SillyTavern when the file is made. A line for each. |
| `character` | One whole character, as the [[Character library]] holds it. A line for each. |
| `chat` | One chapter's chat: every message, as SillyTavern's chat file holds it. A line for each chapter that has one. |
| `picture` | One picture file of one character. A line for each. |
| `end` | The last line, with a count of everything. |

Records are written **whole**, the way they are saved. So when a world or a character gains a new field, it travels in the file with no change here, and a lorebook travels with everything SillyTavern keeps in it.

The format is at **version 2** since lorebooks became SillyTavern's own (13 Dec 2026). A version 1 file, made when DWE kept its own copies of lorebooks, still opens: its lorebooks are turned into SillyTavern books as they are read, and the links inside its world and characters are turned from ids into those books' names.

## Why it's there

Dazia approved a world saved as one file, for backup and for sharing, on 12 Dec 2026. See [[Export and import a world]].

It is lines of text, not one big document and not a zip, for three reasons:

- **A big world never has to be held whole.** It is written a line at a time and read a line at a time, which matters on a phone.
- **A damaged file still gives up what it has.** A file with no `end` line is known to be cut short, and everything before the cut is still read.
- **Nothing has to be added to DWE to read or write it.** No outside code.

## How it works

**What goes with a world** is worked out from ids, never from names ([[Ids, not names]]), and for lorebooks from the names the links keep, since a lorebook is a SillyTavern book and has no id (see [[Lorebook library]]):

- the characters the world points at, or who point at it: a chapter's players, and a character's version for one of the world's campaigns;
- the lorebooks the world, its campaigns, its stories or those characters link to;
- a character leaves with its versions for this world only. Its versions for other worlds stay home.

One exception is said out loud on the Export screen: the characters a chapter's text names are offered too, because few characters are tied to a campaign yet.

**Reading** happens twice, and the file is never held whole. The first time through keeps the small records and only counts the chats and pictures, to show what the file holds. The second time, when Import is pressed, the chats and pictures are written as they go by.

**What bringing a file in would do** is worked out first, as a plan, without doing any of it. The screen shows the plan. Import does exactly what the plan says.

- A world that is not here is added under its own ids.
- A world that is here comes in beside it under **new ids throughout**, named "… (imported)", unless "in place of mine" was chosen.
- A character that is here and the same is left alone. One that differs stays yours unless the file's was chosen.
- A lorebook SillyTavern does not have is made there. One of the same name that says the same is left alone. One of the same name that **differs** stays yours unless the file's was chosen, and that is asked about first, because it writes over a SillyTavern book. Two names that differ only in their capitals are the same book, as they are to SillyTavern. A linked book that was already missing when the file was made is not in it, and its link comes in as "Not found".
- A version the file has for a campaign your character has none for is always added. That adds, and replaces nothing.
- A stat or skill an incoming character's sheet uses is matched to yours by id, then by name, and added only when you have none like it.
- A chat becomes a new chat file under a name nothing has yet.
- A picture file that is already here is never written.

**The order of the writing** keeps a stopped import harmless: pictures and chats first (new files nothing points at yet), then lorebooks (into SillyTavern), then characters, and the world last. Run again, it carries on.

**A kind of line this version does not know** is skipped and counted, never an error. So a file from a newer DWE with something extra in it still imports, and the screen says a part was left out.

## Rules to keep

- **Bringing a file in never writes over anything unasked.** Keep that in anything added to the import.
- **Anything new that is kept in a file of its own and belongs to a world or a character needs a line of its own here.** A character's memory file or a map is not in a world's file until it has one: written by the export, read by the import, and counted in the plan. Until then the Export screen must not say it is included.
- Raise the format's version only when an older DWE would read a newer file **wrongly**. A new kind of line does not need it.
- A picture line is believed only when its file name carries the id of the character it says it belongs to, and only names a character's record uses are written. So a file can never put anything but a character's own pictures into DWE's files.
- Only a chat's author's note is taken from its header. Everything else in the header belongs to the SillyTavern it came from.
- SillyTavern writes over a chat file of the same name without a word, and answers "no chats" and "it failed" the same way. So the import always asks which names are taken first, and never reads that answer as "none".

## Known gaps

- Pictures inside chat messages are not in the file.
- A character's memory has no line yet, so it is not in the file; a story's Canon lorebook is, being a lorebook, and it keeps its mark. But a world that comes in **beside** yours gets new ids, so its story is a new story and that Canon book is no longer marked as its Canon: it comes in as an ordinary attached book, and memory starts a new one. See [[Canon memory]]. Other parts still being built have no line either. See [[Coming next]].
- A single chat is one line, so a very long chat is held whole while it is written.

## Where it lives

`src/worldFile.js` (what the file is, who goes with a world, reading, and the plan; plain), `src/worldFileExport.js` (writing one), `src/worldFileImport.js` (bringing one in). The tests' home in memory is `test/support/worldFileHome.mjs`.

## Related

- [[Export and import a world]]
- [[Storage]]
- [[Saved files]]
- [[Ids, not names]]
- [[Stage card]]
