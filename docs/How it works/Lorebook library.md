---
tags:
  - dwe/how-it-works
status: on main
since: PR 2
changed: PR 40
updated: 2026-12-13
---
# Lorebook library

The lorebooks behind the [[Lorebooks tab]]. They are SillyTavern's own books (it calls them World Info). DWE keeps no copy of any: it reads them, changes them when you ask, and remembers only which places use which book.

## What it does

**A book** is a SillyTavern lorebook, known by its name. SillyTavern keeps each book as a file of that name, so the name is what a world, campaign, story or character keeps to say "I use this book".

**What DWE adds to a book**, inside the book's own file, in a corner SillyTavern keeps for extensions:

- a note for yourself about what the book is for (the AI is not told it);
- for a story's Canon lorebook, which story it is the Canon of, by id. That is how memory finds it again, whatever it is renamed to. See [[Canon memory]].

**An entry** is a piece of text the AI is told when it matters. The Lorebooks tab shows these parts of it:

| On screen | What it is |
| --- | --- |
| title | For finding it again. The AI is not told this. |
| what the AI is told | The text. |
| always | Told with every reply, keywords or not. |
| keywords | Any of them in the recent chat brings the entry in. A keyword can be a pattern, such as `/dragons?/i`. |
| it also needs | A second list that narrows it: any, all, none, or not all of them. |
| on/off | Its switch. |
| where it goes | Where the text goes in the prompt; for inside the chat, how many messages from the newest, and who it is said by. |
| order | Among entries in the same place, a higher number sits later, closer to the reply. |
| other settings | SillyTavern's other entry settings (chance, groups, timing and the rest). Shown, never changed here. |

An entry is known by its number in the book, the one SillyTavern gave it. A new entry takes the next number after the highest.

## Why it's there

Lorebooks are the third library, parallel to worlds and characters, as Dazia asked. A book is not owned by anything; things point at the books they use. See [[Three libraries side by side]] and [[Lorebook layers]].

DWE first kept copies of lorebooks in files of its own. On 13 Dec 2026 Dazia asked why it was not simply sorting SillyTavern's existing books, as DES's Lore Library did, and chose to have DWE link to SillyTavern's books by name with no copies. One set of books is simpler: nothing to import, nothing to bring up to date, and SillyTavern's own editor and DWE always show the same thing.

What that costs: a link is a name. Rename a book here and every link follows. Rename it in SillyTavern's own editor and the links here show "Not found" until you point them at the new name, which is one step on the [[Lorebooks tab]].

## How it works

- **Listing.** One request to SillyTavern answers every book's name and DWE's marks in it, so the tab never opens every book. A book's entries are read only when the book is opened or a chapter needs it.
- **Reading.** A book is read through SillyTavern's own function for it, which is the same copy SillyTavern's editor works from.
- **Saving changes only what changed.** DWE remembers the book as it was when it was read. A save works out what you changed since, and puts just that into SillyTavern's book as it stands at that moment. So settings the screen never showed, entries someone added in SillyTavern meanwhile, and anything else SillyTavern keeps in the file all stay.
- **Saving goes through SillyTavern's own save**, so its World Info editor and its own cache keep in step. If SillyTavern's editor has that book open, it is drawn again from what was saved; left alone it would write its older copy back.
- **A new book** is refused, in plain words, when SillyTavern could not keep a file of that name (a slash, a colon and a few other characters; a name ending in a dot or a space; a few names Windows keeps for itself) or when a book of that name is already there, capitals aside.
- **Renaming** writes the book under the new name and removes the old file, which is how SillyTavern itself renames. If the book was switched on in SillyTavern's own list, it stays switched on under the new name. Then every link here that named the old book is pointed at the new one.
- **Deleting** uses SillyTavern's own way of removing a book, which also takes it off SillyTavern's lists.
- **One write at a time**, in the order asked.
- The tab shows a rough size for each entry: about one token per four characters.

## Rules to keep

- No copy of a book is kept in DWE's files. Links are names.
- A book is only ever changed, never written whole over SillyTavern's, except when a book arrives whole and the person chose it (a world's file, see [[World file]]).
- Everything written goes through SillyTavern's own save.
- DWE writes a book only when the person edits it, or when memory writes a story's Canon book.
- SillyTavern's field names are used as a file format. None of its code.
- This is the one exception to [[Ids, not names]], and it is SillyTavern's doing: a book has no id there, only its file name.

## Known gaps

- SillyTavern's save does not say when the server refused it, so a failed save can go unnoticed until the book is read again.
- A note written on a copy in the old library is not carried over when that copy turned out to be unchanged and was simply linked. See [[Moving the old lorebook copies]].

## Where it lives

`src/lorebooks.js` (books, entries, keywords, names SillyTavern can keep), `src/lorebookStore.js` (reading and writing SillyTavern's books), `src/lorebookSillyTavern.js` (to and from SillyTavern's shape, and putting a change into its record), `src/sillytavern.js` (the calls to SillyTavern). Tests: `test/lorebooks.test.mjs`, `test/lorebooks.browser.test.mjs`.

## Related

- [[Lorebooks tab]]
- [[How lore reaches a reply]]
- [[Canon memory]]
- [[Moving the old lorebook copies]]
