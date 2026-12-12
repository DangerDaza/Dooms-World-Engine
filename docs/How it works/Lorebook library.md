---
tags:
  - dwe/how-it-works
status: on main
since: PR 2
changed: PR PRNUM
updated: 2026-12-12
---
# Lorebook library

The data behind the [[Lorebooks tab]]: books of entries, shared by every world.

## What it keeps

**A book:** a name, a note for yourself (the AI is not told it), its entries, where it was copied from if it came from SillyTavern, and when it was made and changed.

**A Canon lorebook** is a book memory keeps for one story. It carries one thing more: which story it is the Canon of, by id. That is how memory finds it again, whatever you rename it to. In every other way it is an ordinary book. See [[Canon memory]].

**An entry** is a piece of text the AI is told when it matters:

| Field | What it is |
| --- | --- |
| title | For finding it again. The AI is not told this. |
| content | What the AI is told. |
| always | Told with every reply, keywords or not. |
| keys | Keywords. Any of them in the recent chat brings the entry in. A keyword can be a pattern, such as `/dragons?/i`. |
| alsoKeys, alsoRule | A second list that narrows it: it also needs any, all, none, or not all of them. |
| enabled | Its on/off switch. |
| place, depth, role | Where the text goes in the prompt; for inside the chat, how many messages from the newest, and who it is said by. |
| order | Among entries in the same place, a higher number sits later, closer to the reply. |
| more | SillyTavern's other entry settings (chance, groups, timing and the rest), kept as they were. |

**The short list** holds one line per book (name, how many entries, how many are always on, how many are switched off, where it came from), so the Lorebooks tab never opens every book.

## Why it's there

Lorebooks are the third library, parallel to worlds and characters, as Dazia asked. A book is not owned by anything; things point at the books they use. See [[Three libraries side by side]] and [[Lorebook layers]].

DWE has its own lorebook files, and does not use SillyTavern's own list, so that:

- attaching a book to a world never changes anything in SillyTavern;
- a book can be attached to many places at once;
- DWE could keep its lore if it ever moves to another platform.

## How it works

- Each book is its own file, with the short list beside them. See [[Saved files]].
- Settings a SillyTavern entry can have that DWE has no control for are kept under `more`, by SillyTavern's own names, so a book copied from SillyTavern behaves the same when handed back to SillyTavern's engine. Only values that differ from SillyTavern's defaults are kept.
- An entry copied from SillyTavern remembers its number there, so copying the book again updates it.
- The tab shows a rough size for each entry: about one token per four characters.

## Rules to keep

- SillyTavern's field names are used as a file format. None of its code.
- Never write SillyTavern's lorebook files.

## Where it lives

`src/lorebooks.js` (books, entries, keywords, the short list), `src/lorebookStore.js` (the files), `src/lorebookSillyTavern.js` (to and from SillyTavern's shape). Tests: `test/lorebooks.test.mjs`.

## Related

- [[Lorebooks tab]]
- [[How lore reaches a reply]]
- [[Canon memory]]
- [[Import from SillyTavern]]
