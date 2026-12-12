---
tags:
  - dwe/screen
status: on main
since: PR 2
updated: 2026-12-12
---
# Import from SillyTavern

Copies SillyTavern's own lorebooks (it calls them World Info) into DWE's lorebook library. SillyTavern's files are never changed.

## What it does

From the [[Lorebooks tab]], **Import from SillyTavern** lists SillyTavern's lorebooks. Tick the ones you want and run it. Each becomes a DWE lorebook with all its entries.

**Running it again brings a copy up to date.** The DWE book keeps its id, its name and its note. Entries copied before stay the same entries. Entries that are gone from SillyTavern go. Entries you added by hand in DWE stay, at the end.

Characters brought over from DES are linked to the book DES had for them, once that book is here.

Everything an entry can do in SillyTavern comes across, including the settings DWE has no control for yet. They are kept as they were, so the book behaves the same when its entries are handed back to SillyTavern's engine for a reply.

## Why it's there

DES's Lore Library books are SillyTavern lorebooks. So this one import brings across both plain SillyTavern lore and everything built up in DES, without DWE needing to read DES's lorebook code.

It is re-runnable because lorebooks keep being made outside DWE (by hand, or by other tools that write SillyTavern lorebooks), and a copy should be easy to refresh.

## How it works

- Only SillyTavern's field names are used, as a file format. None of its code. See [[Ground rules]].
- A DWE book remembers which SillyTavern book it was copied from, and each copied entry remembers its number there. That is how a second run updates and never makes a second book.
- If a book was copied from a SillyTavern lorebook that is itself switched on in SillyTavern, DWE leaves its copy out of the reply, so nothing is told twice. See [[How lore reaches a reply]].

## Rules to keep

- Never write SillyTavern's lorebook files.

## Known gaps

- An entry that was tied to certain SillyTavern character cards loses that tie. The import counts these and says how many.

## Where it lives

`src/lorebookSillyTavern.js` (the two shapes), `src/lorebookActions.js` (running it), `src/lorebookScreens.js` (the screen), `src/sillytavern.js` (reading SillyTavern's books).

## Related

- [[Lorebooks tab]]
- [[Lorebook library]]
