---
tags:
  - dwe/screen
status: on main
since: PR PRNUM
updated: 2026-12-12
---
# Memory panel

A panel inside a chapter that lists what memory has just noted, so a wrong fact can be fixed or deleted before it is told to the AI again. It opens from the quill at the top of the chapter.

![[memory-panel-desktop.webp]]

## What it does

- **The quill** sits at the top of a chapter that is being played, beside ⋯. A small number on it counts what was noted since you last looked.
- **Press it** and the panel opens beside the chat. On a phone it takes the whole screen; ✕ closes it.
- **At the top:** whether memory is on, when the next update comes, and how the last one went. **Update now** reads the latest messages at once. **Open the Canon lorebook** goes to the story's Canon lorebook on the [[Lorebooks tab]].
- **Below, each update, the newest first,** in four groups: History, Canon, Character facts, Relationships. Each group says where its lines were filed.
- **Fix** opens the line in a box. Save changes it where it was filed: in the Canon lorebook, or with the character.
- **Delete** asks first, then takes the line out where it was filed.
- **Undo, in place of Delete,** shows on a line that replaced older words: a canon entry that was rewritten, or a new view of someone. It puts back what was there before. "What it said before" shows those words.
- A line you have changed is marked **Fixed**. One you took out stays on the list, struck through, marked **Deleted** or **Put back as it was**.
- The passing notice after an update ("Memory noted 2 history lines… Tap here to look it over.") opens this panel, from SillyTavern's own screen too.

![[memory-panel-phone.webp]]

## Why it's there

A memory that writes things down by itself will sometimes write down something wrong. Left alone, a wrong fact is told to the AI again and again, and the story bends round it.

A "Canon review" was offered to Dazia on 12 Dec 2026: "a list of what the memory call just pulled out, where you can fix or delete a wrong fact before it spreads into later turns." Dazia approved it the same day.

## How it works

- The panel is a tool of the chapter view. It shares the one drawer every tool uses, so it never fights another panel for the screen. See [[Parts inside a chapter]].
- What it lists is kept with the chapter's chat: the last eight updates. Close the chapter and open it another day, and the list is still there.
- Fixing or deleting a line changes the real thing, not a copy. The list only remembers where each line went.
- While you are typing in a box, the panel is not redrawn, even if an update finishes meanwhile.
- A finished chapter has no quill. Memory only reads a chapter that is being played.

## Rules to keep

- Deleting asks first, like everywhere in DWE.
- The panel never edits a chapter's files or its chat. It changes the Canon lorebook and the characters' memory, through [[Canon memory]].
- It is the only memory file that touches the page.
- It does not redraw under someone typing.

## Waiting on Dazia

- **A panel inside the chapter, behind a quill.** A screen of its own was the other way. The panel keeps the chat in view while you check what was noted about it.
- **The last eight updates are kept to look over.** Older ones drop off the list. What they filed stays where it was filed.
- **The quill as its symbol,** and the number on it.

## Known gaps

- Not tried in your own SillyTavern or on a real phone. See [[Not tried for real yet]].
- Only the last eight updates can be undone from here. Anything older is changed on the [[Lorebooks tab]] or the character's [[Memory tab]].
- On a wide screen the D button's starting spot sits over the top corner of the panel. It can be dragged away. See [[Known gaps]].
- Several lines cannot be deleted at once.

## Where it lives

`src/memoryTool.js` (the quill, the panel, its buttons), `src/memoryScreens.js` (its markup), `src/memoryReview.js` (the list kept with the chat), `src/memoryRun.js` (fixing and deleting where a line was filed), `memory.css` (its look), `index.js` (the notice that opens it).

## Related

- [[Canon memory]]
- [[Memory tab]]
- [[Chapter view]]
- [[Parts inside a chapter]]
- [[Lorebooks tab]]
