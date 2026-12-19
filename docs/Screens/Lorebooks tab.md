---
tags:
  - dwe/screen
status: on main
since: PR 2, PR 11, PR 12
changed: PR 40
updated: 2026-12-19
---
# Lorebooks tab

Every lorebook SillyTavern has, on one screen, sorted into folders by where it is attached.

![[lorebooks-desktop.webp]]

## What it does

The books here are **SillyTavern's own**. There is nothing to import and DWE keeps no copy: what you change here is changed in SillyTavern, and what you change in SillyTavern's World Info shows here.

**Left: the books, in folders.** A folder for each world, with its campaigns inside it and their stories inside those; one for **Characters**; and **Not attached** at the bottom. A folder can be shut and opened. A book attached in two places is in both folders. Each book still carries its small tags for where it is attached; a book a campaign's version of a character has of its own is under **Characters** with a **Version** tag ("Version: Ottla, in Miros"), which opens that version's Lorebooks tab ([[Campaign versions]]). Above them: a find box, and All / Attached / Not attached. Under them: **+ Lorebook**, which makes a new book in SillyTavern, and **Select**.

**Not attached** starts shut once anything is attached, so a long list of SillyTavern books you do not use here stays out of the way. It opens by itself when you make a new book, since a new book is not attached to anything yet, and while the book you have open is inside it. Finding something by name opens every folder.

**Middle: the picked book's entries.** Each with an on/off switch. A find box, and sorting by the book's order, title, order number or size. **+ New entry** makes the entry at once. The book's line says how SillyTavern itself uses it: whether it is also switched on in SillyTavern's own list, and how many of its entries are tied to certain SillyTavern characters.

**Right: the picked entry.** Everything about it, saved as you type. There is no Save button; a small mark says "saving" then "saved".

An entry has:

- a **title**, for finding it again (the AI is not told this);
- **when the AI is told**: always, with every reply, or when a keyword comes up;
- its **keywords**, and a second list that narrows it ("it also needs" any, all, none or not all of them);
- **what the AI is told**;
- **where it goes** in the prompt, its order, and for an entry placed inside the chat, how many messages from the newest and who it is said by;
- **other settings, set in SillyTavern** (chance, groups, timing and the rest), shown so you can see them, and left exactly as they are.

**A phone shows one panel at a time**, deepest first, with a way back:

![[lorebooks-phone.webp]]

**Attaching a book.** A book's own page has **Attach**: a list of every world, campaign and character, to tick. The book is then attached to exactly the places ticked. Attaching only ever changes DWE's own links. Nothing is switched on or off in SillyTavern.

![[lorebooks-attach-desktop.webp]]

Books can also be ticked from the other side, in the **Lorebooks** block on a world's, campaign's and story's screen and on a character's Lorebooks tab.

**Several books at once.** Hold Shift and click books in the list (a run from the last one clicked, down the folders as they are shown), Ctrl-click single ones, or press **Select** and tap them. A bar shows how many are picked, with All, Cancel, **Attach** and **Detach**. Attach adds the ticked books to each place you tick. Detach lists only the places that have one of them, and takes them off. Neither touches a place or a book you did not tick.

![[lorebooks-select-several-desktop.webp]]

**Renaming a book** renames it in SillyTavern too, and everything it is attached to here follows. A name SillyTavern could not keep as a file is refused in plain words, and the form stays open with what you typed.

**Deleting a book** asks first, and says that it is gone from SillyTavern too. Whatever it was attached to simply stops using it.

**A link that leads nowhere.** If a book is renamed or deleted in SillyTavern's own editor, the places that used it show its old name with a **Not found in SillyTavern** tag. Open it and choose the book it is now ("Point the links there"), or take the links away. Chapters play without it until then.

**The first start after the update** moves the books DWE used to keep for itself into SillyTavern, by itself, and a note at the top of this tab says what happened to each. See [[Moving the old lorebook copies]].

## Why it's there

Lorebooks are the third library. Dazia asked for them to sit parallel to worlds, like characters. See [[Three libraries side by side]].

DWE first kept its own copies of lorebooks. Dazia asked why:

> [!quote] Dazia, 13 Dec 2026
> "So for lore books, is there a reason that we are making copies of lore books and not just sorting the existing silly tavern books like the OG DES Lore library?"

Offered keeping the copies, or having DWE link to SillyTavern's books by name with no copies, they chose the second ("B"). So the copies went, and with them the import screen.

The layout follows DES's Lore Library:

> [!quote] Dazia, 11 Dec 2026
> "They can use uh, the lore library from DES as a template. because that's kind of what I'm looking for."

And selecting several:

> [!quote] Dazia, 11 Dec 2026
> "in the Lorebooks we need a way to select multiple lore books by holding shift then attach them or detach them"

Offered a menu or dragging for where they go, Dazia picked the menu.

**Laid out after DES, written fresh.** DES's Lore Library file was already in the commit DES was forked from, so its lines can't be shown to be Dazia's own. So nothing was copied: only the layout was followed. What a folder means is also different. DES filed books into folders by hand and switched them on and off in SillyTavern. Here a world, campaign, story or character says which books it uses, the folders show that, and SillyTavern's own list is never switched.

## How it works

- The list of books is SillyTavern's own list, asked for when the tab is opened. A book's entries are read when the book is opened, so a book's row shows how many entries it has only once it has been read. See [[Lorebook library]].
- Each change is made to the book in memory at once and written 600 milliseconds after the last one, and also on leaving. Every write of a book goes through one queue, so an older copy can never land on a newer one.
- A save puts only what you changed into SillyTavern's book as it stands at that moment. Settings the screen never showed, and anything changed in SillyTavern's own editor meanwhile, stay as they are.
- Everything is written through SillyTavern's own save, so its World Info editor shows the change at once.
- Memory writes a story's Canon lorebook through that same queue. A book that is open here is changed in place, so what you are typing and what memory adds never undo each other. See [[Canon memory]].
- While you type, the screen is not redrawn, because a redraw replaces the box and a phone drops its keyboard. Only the small parts round the box are refreshed.
- Where a book is attached is read from every world's file and from the characters. A world that can't be read is counted and left alone, never guessed at.
- The whole tab is one screen for three addresses (the books, a book, an entry). On a wide screen all three panels show; a phone shows the deepest alone.

How the entries reach the AI is on [[How lore reaches a reply]].

## Rules to keep

- No copy of a book is kept. The books are SillyTavern's.
- Every write of a book goes through the one queue, and through SillyTavern's own save.
- A book is only ever changed, never written whole over SillyTavern's.
- Attaching and detaching change only DWE's links. Never switch a book on or off in SillyTavern's own list.
- No redraw while someone is typing.
- Attach and Detach for several books never touch a place or a book that was not ticked. Attach on one book's own page sets exactly the places ticked. The two are different on purpose.
- Deleting asks first, and says the book is gone from SillyTavern too.

## Waiting on Dazia

- Folders by where a book is attached was Claude's pick, approved by Dazia on 13 Dec 2026 ("Go, with your three picks"). The details inside it are Claude's: "Not attached" starting shut once anything is attached (and opening for a book just made or the one that is open), a book showing in every folder it is attached to, and which folders are open being forgotten when the page is loaded again.
- A **Select** button for phones (not a long press). Leaving the tab ends a selection.
- Story links kept as a third layer.
- **+ New entry** makes the entry at once.
- SillyTavern's engine picks which entries reach the AI. Dazia never answered that question; an own matcher is not built.

## Known gaps

- A book renamed in SillyTavern's own editor is not followed by itself. Its links show "Not found" until you point them at the new name, in one step.
- A book that SillyTavern itself has linked to a character or a persona can't be renamed from here, because those links would be lost. The tab says so and asks you to rename it in SillyTavern.
- Two names that differ only in their capitals are one file to SillyTavern, so a rename that only changes capitals is refused.
- No view of which lore was used in the last reply.
- No drag to reorder entries, no copying or moving entries between books, no switching several on or off or deleting several books at once.
- No folders of your own making, as DES's libraries were. The folders are the places books are attached to.
- On a wide screen the D button's starting spot covers the right edge of the entry panel. It can be dragged away.
- Tested inside a real SillyTavern 1.19.1 with made-up books. Not tried in your own SillyTavern or on a real phone. See [[Not tried for real yet]].

## Where it lives

`src/loreLibraryScreens.js` (the three panels and the folders), `lore.css`, `src/lorebookActions.js` (what the buttons and boxes do), `src/lorePage.js` (the only lorebook file that touches the page), `src/lorebookScreens.js` (the Lorebooks block on other screens), `src/lorebooks.js`, `src/lorebookStore.js`, `src/lorebookLinks.js`.

## Related

- [[Lorebook layers]]
- [[Lorebook library]]
- [[Canon memory]]
- [[Moving the old lorebook copies]]
- [[How lore reaches a reply]]
