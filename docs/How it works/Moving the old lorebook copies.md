---
tags:
  - dwe/how-it-works
status: on main
since: PR 40
updated: 2026-12-14
---
# Moving the old lorebook copies

A one-time step for anyone who used DWE before 13 Dec 2026, when it still kept its own copies of lorebooks. It turns those copies into links to SillyTavern's own books, by itself, and tells you what it did.

## What it does

The first time DWE starts after the update, it looks at every book it used to keep and gives each one a home in SillyTavern:

| The old book was | What happens |
| --- | --- |
| a copy of a SillyTavern book, and still says what SillyTavern's book says | Nothing is written. Its links now point at SillyTavern's own book. |
| a copy that was changed in DWE afterwards | It is written to SillyTavern as a new book with "(from DWE)" on its name. SillyTavern's own book is left alone, and you choose later which to keep. |
| a book made in DWE, a story's Canon book, or a copy whose original is gone from SillyTavern | It is written to SillyTavern under its own name, with "(from DWE)" added when a different book already has that name. |

Then every place that used an old book (a world, campaign, story or character) is pointed at the book's name in SillyTavern. A link to a book that was already gone is taken away.

A name SillyTavern could not keep as a file is made safe first. A Canon book called "Canon: The debt" becomes "Canon - The debt", because a file name can't hold a colon.

**The report.** A note at the top of the [[Lorebooks tab]] says how many books there were, how many now link to SillyTavern's own, how many were written out, and what became of each one. **Got it** puts the note away.

**The old files stay as a backup.** Nothing reads them any more. [[Settings]], under Your data, has "Old lorebook copies", with a button that removes them. It asks first, and it never touches a book of SillyTavern's.

## Why it's there

Dazia chose on 13 Dec 2026 to have DWE link SillyTavern's books by name and keep no copies. Books already in DWE's library had to go somewhere, without losing anything typed into them and without writing over anything in SillyTavern.

That it runs by itself on the first start, with a report, was Claude's pick, approved by Dazia the same day ("Go, with your three picks"). The other way would have been a button with a preview.

## How it works

- "Still says what SillyTavern's book says" compares the entries by their numbers: the same words and the same settings the screens show. How a file happens to be laid out does not count.
- A book written out keeps each entry's number from SillyTavern where it had one, so it lines up with the original.
- The move waits for SillyTavern to have its list of books. Lorebooks are not handed to a reply, and the Lorebooks tab does not list, until the move has had its turn, so a link is never read half-moved.
- **It can be cut short and run again.** A book it already wrote is found in SillyTavern, by name and by what it says, and linked rather than written a second time.
- A world that can't be read keeps its old links, the note says so, and the move tries again at the next start.
- What the move did is kept with the settings (`lorebookMove`), so it runs once. See [[Settings keys]].
- Someone who never had an old library sees nothing at all.

## Rules to keep

- No book of SillyTavern's is ever written over.
- The old files are only read, until the person has them removed in Settings.
- A move that stopped can simply run again.
- Removing the old files asks first.

## Known gaps

- A note written on an unchanged copy is not carried over: the copy becomes a plain link to SillyTavern's book, which has no note.
- A world whose file can never be read keeps the move open, and it is tried again at every start.
- Tried inside a real SillyTavern 1.19.1 with a made-up library, where it left SillyTavern's own books byte for byte as they were. Not tried on your real library yet. See [[Not tried for real yet]].

## Where it lives

`src/lorebookMove.js` (the move), `src/lorebookOld.js` (reads the old files, and removes them when asked), `src/loreLibraryScreens.js` (the note), `src/settingsScreens.js` and `src/settings.js` (the button). Tests: `test/lorebookMove.test.mjs`, and in a browser in `test/lorebooks.browser.test.mjs`.

## Related

- [[Lorebooks tab]]
- [[Lorebook library]]
- [[Settings]]
- [[Saved files]]
