---
tags:
  - dwe/how-it-works
status: on main
since: PR 69
updated: 2026-12-22
---
# Saves across devices

How DWE stops a phone and a PC from saving over each other's changes, and the copies it keeps so a bad save can be undone.

## What it does

**A save never throws away what another device saved.** Say DWE is left open on the PC, a character is added on the phone, and then any character is changed on the PC. Before, the PC wrote its old copy of the character file over the top and the new character was gone. Now the PC sees that the file changed, takes in what the phone did, and saves both. The same goes for a world's file, a campaign's items and a character's memory.

**Screens catch up.** When you come back to a page that was hidden (you switched to the other device and back), or open the app again, DWE reads the list of worlds, the characters and the open world again, and draws the screen again if nothing is half done on it. Opening the Worlds screen reads the list too, so a world made or deleted on the other device shows.

**The last few versions are kept.** Just before a world's file or the character file is saved over, DWE keeps a copy of it as it was. It keeps the last 5 of each. Settings › Your data › Kept copies lists them, newest first, with when each was taken and why, and **Put this back** puts one back (it asks first, and keeps what was there as a copy too, so that can be undone as well). A deleted world is kept the same way, so it can be put back.

## Why it's there

The whole-project review of 22 Dec 2026 found that DWE loaded a world and the characters once and kept that copy until the page was refreshed, so the device that saved last won. Dazia first thought it was SillyTavern's problem; it was DWE's own. On being told so, and on the small backup Claude proposed ("keep the last few copies of each world and the character file automatically, so a bad save can be undone", not a whole backup system), Dazia said: "Sure do it" (22 Dec 2026).

The same review found that an older branch, picked with the Update button, drops any field it doesn't know the next time it saves. The kept copies are how that is undone.

## How it works

**Read before writing.** Every save reads the file again first and compares it with what this page last read or wrote. If it is the same, the save goes ahead as before.

**Merge when it changed.** If the file changed, the copy being saved is merged with the file as it is now, against the version that copy was made from:

- what only one side changed is taken from that side;
- where both changed the very same thing, the save being made wins;
- lists of records (campaigns, stories, chapters, quests, intros, characters) are merged record by record, by their ids, and a character's versions by their campaign, so a record added on one side and another changed on the other both stay;
- a record one side removed and the other changed is kept: a change is never lost to a removal;
- lists of names (the lorebooks something links to) take what each side added and removed.

DWE knows which version a copy was made from because it remembers the objects of each version it hands out, and a copy still holds most of them. So an older copy saved later from the same page cannot undo what that page already saved either.

**Changes made away from the screens** (items after a reply, a memory pass, a chapter noting when it was played) already make their change to the file as it stands; they now read the file again first, so that is the file as another device left it.

**The list of worlds is shared through a file.** SillyTavern saves its settings whole, so one device's old copy of them can drop a world another device made. The list is therefore also kept in `dwe-worlds.json`, changed one entry at a time as it stands on disk, and read when the Worlds screen opens. A world only one device's settings name is kept while its file is there.

**Kept copies.** A copy is taken at most every 15 minutes for ordinary saves (so typing in the Workshop doesn't make one a keystroke), and always before changes from another device are merged in, before a copy is put back and before a world is deleted. Each copy is a file of its own, listed in `dwe-kept.json`. A copy that can't be made never stops the save it comes before. See [[Saved files]].

## Rules to keep

- A save reads the file first and merges; it never writes a stale copy over a newer file. Anything new that keeps a file of its own and is saved whole goes through the same steps (`src/saveMerge.js`).
- Where both sides changed the same thing, the save being made wins: it is the change the person just made on the screen in front of them.
- A change is never lost to a removal.
- A kept copy is only ever added, put back or let go when there are more than 5. Putting one back keeps what was there first.
- Kept copies are DWE's own files only. SillyTavern's chats and settings are SillyTavern's, and are not copied (Dazia: out of scope).

## Known gaps

- Two devices saving within the same moment can still cross: the file is read, then written, and the other device's write can land in between. Moving between devices, as people do, is covered.
- Both sides changing the same field merge as "this save wins", not by asking.
- A campaign's items and a character's memory are kept up to date across devices but have no kept copies; only worlds and the character file do, as Dazia asked.
- SillyTavern's own settings (DWE's switches among them) are saved whole by SillyTavern, and a device's old copy can still undo a switch changed on another. That is SillyTavern's to mend.

## Where it lives

`src/saveMerge.js` (the merge and which version a copy came from), `src/store.js` (worlds, the shared list, the character file: read first, merge, keep a copy, write), `src/keptCopies.js` (the copies and their list), `src/keptScreens.js` and `src/keptActions.js` (the Kept copies block in Settings › Your data), `src/itemStore.js` and `src/memoryStore.js` (read again before each change).

## Related

- [[Storage]]
- [[Saved files]]
- [[Settings]]
