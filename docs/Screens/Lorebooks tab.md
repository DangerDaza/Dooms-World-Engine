---
tags:
  - dwe/screen
status: on main
since: PR 2, PR 11, PR 12
changed: PR PRNUM
updated: 2026-12-12
---
# Lorebooks tab

Every lorebook on one screen, in three panels.

![[lorebooks-desktop.webp]]

## What it does

**Left: the books.** Each with small tags for where it is attached (a world, a campaign, a story, a character). Above them: a find box, and All / Attached / Not attached. **+ New lorebook**, and **Import from SillyTavern**.

**Middle: the picked book's entries.** Each with an on/off switch. A find box, and sorting by the book's order, title, order number or size. **+ New entry** makes the entry at once.

**Right: the picked entry.** Everything about it, saved as you type. There is no Save button; a small mark says "saving" then "saved".

An entry has:

- a **title**, for finding it again (the AI is not told this);
- **when the AI is told**: always, with every reply, or when a keyword comes up;
- its **keywords**, and a second list that narrows it ("it also needs" any, all, none or not all of them);
- **what the AI is told**;
- **where it goes** in the prompt, its order, and for an entry placed inside the chat, how many messages from the newest and who it is said by.

**A phone shows one panel at a time**, deepest first, with a way back:

![[lorebooks-phone.webp]]

**Attaching a book.** A book's own page has **Attach**: a list of every world, campaign and character, to tick. The book is then attached to exactly the places ticked.

![[lorebooks-attach-desktop.webp]]

Books can also be ticked from the other side, in the **Lorebooks** block on a world's, campaign's and story's screen and on a character's Lorebooks tab.

**Several books at once.** Hold Shift and click books in the list (a run from the last one clicked), Ctrl-click single ones, or press **Select** and tap them. A bar shows how many are picked, with All, Cancel, **Attach** and **Detach**. Attach adds the ticked books to each place you tick. Detach lists only the places that have one of them, and takes them off. Neither touches a place or a book you did not tick.

![[lorebooks-select-several-desktop.webp]]

**Deleting a book** asks first and takes it off everything it was attached to.

## Why it's there

Lorebooks are the third library. Dazia asked for them to sit parallel to worlds, like characters. See [[Three libraries side by side]].

The layout follows DES's Lore Library:

> [!quote] Dazia, 11 Dec 2026
> "They can use uh, the lore library from DES as a template. because that's kind of what I'm looking for."

And selecting several:

> [!quote] Dazia, 11 Dec 2026
> "in the Lorebooks we need a way to select multiple lore books by holding shift then attach them or detach them"

Offered a menu or dragging for where they go, Dazia picked the menu.

**Laid out after DES, written fresh.** DES's Lore Library file was already in the commit DES was forked from, so its lines can't be shown to be Dazia's own. So nothing was copied: only the layout was followed. What attaching means is also different. DES filed books into folders and switched them on and off in SillyTavern. Here a world, campaign, story or character says which books it uses, and the tags show that.

## How it works

- Each book is its own file, with a short list beside them so this screen never opens every book. See [[Lorebook library]].
- Each change is made to the book in memory at once and written 600 milliseconds after the last one, and also on leaving. Every write of a book goes through one queue, so an older copy can never land on a newer one.
- Memory writes a story's Canon lorebook through that same queue. A book that is open here is changed in place, so what you are typing and what memory adds never undo each other. See [[Canon memory]].
- While you type, the screen is not redrawn, because a redraw replaces the box and a phone drops its keyboard. Only the small parts round the box are refreshed.
- Where a book is attached is read from every world's file and from the characters. A world that can't be read is counted and left alone, never guessed at.
- The whole tab is one screen for three addresses (the books, a book, an entry). On a wide screen all three panels show; a phone shows the deepest alone.

How the entries reach the AI is on [[How lore reaches a reply]].

## Rules to keep

- Every write of a book goes through the one queue.
- No redraw while someone is typing.
- Attach and Detach for several books never touch a place or a book that was not ticked. Attach on one book's own page sets exactly the places ticked. The two are different on purpose.

## Waiting on Dazia

- A **Select** button for phones (not a long press). Leaving the tab ends a selection.
- Story links kept as a third layer.
- A flat list of books with tags, not DES's folders.
- **+ New entry** makes the entry at once. Deleting a book takes it off everything.
- SillyTavern's engine picks which entries reach the AI. Dazia never answered that question; an own matcher is not built.

## Known gaps

- No view of which lore was used in the last reply.
- No drag to reorder entries, no copying or moving entries between books, no switching several on or off or deleting several books at once.
- On a wide screen the D button's starting spot covers the right edge of the entry panel. It can be dragged away.
- Not tried in your own SillyTavern or on a real phone. See [[Not tried for real yet]].

## Where it lives

`src/loreLibraryScreens.js` (the three panels), `lore.css`, `src/lorebookActions.js` (what the buttons and boxes do), `src/lorePage.js` (the only lorebook file that touches the page), `src/lorebookScreens.js` (the Lorebooks block on other screens, and the import screen), `src/lorebooks.js`, `src/lorebookStore.js`, `src/lorebookLinks.js`.

## Related

- [[Lorebook layers]]
- [[Canon memory]]
- [[Import from SillyTavern]]
- [[How lore reaches a reply]]
