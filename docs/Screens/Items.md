---
tags:
  - dwe/screen
status: on main
since: PR 25
changed: PR 28
updated: 2026-12-14
---
# Items

What the characters you play are carrying. Each one has a pack, the party shares a stash, and the narrator both reads them and keeps them up to date as the story goes. DES called this the inventory.

![[items-panel-desktop.webp]]

## What it does

**The pack button.** At the top of a chapter, beside ⋯, there is a round button with a small pack on it. It opens the Items panel beside the chat. On a phone the panel takes the whole screen. A number on the button says how many changes the story has made since you last looked.

**The panel.**

- A **pack** for each character you play in this chapter, then the **Party stash** that everyone shares.
- Each is a grid of boxes. A box holds one kind of item, however many of it. Twelve arrows are one box with a 12 in its corner.
- "8 of 16" says how many boxes are in use.
- Every item has a small symbol, picked from its name: a key for "Iron key", a pistol for "Unity pistol". You can pick another yourself, from 69.
- **Recent changes** at the bottom: the last dozen things gained, used or moved, and anything that was turned down, with the reason.

![[items-panel-phone.webp]]

**One item.** Press its box.

- **Use one** and **Add one** change how many there are. Using the last one empties the box.
- You can change its name, how many, its symbol, and a **note**: a few words about it. The narrator is told the note.
- **Hand it over** moves some or all of it to another pack or to the stash.
- **Remove** asks first.

![[items-item-desktop.webp]]

**Adding one yourself.** Press the **+** box in a pack or in the stash, give the item a name, and press Add. The symbol follows the name as you type.

**While you play.**

- With each reply, the narrator is given the list of what everyone carries, and told to keep to it: nobody uses or hands over what they do not have.
- When the story puts an item in a pack or takes one out (found, bought, given, stolen, used up, lost, broken), the narrator says so in a small tag at the end of its reply. You never see the tag. In its place Doom Scroll shows a small row, such as "Jack −1 Flick knife, +1 Brass tag".
- The pack changes as soon as the reply is finished, and a short notice says what changed.
- **Swipe, regenerate, edit or delete a reply, and the items follow.** If a reply gave you a key and you swipe to another version, the key goes back. If the new version gives you a lantern instead, you get the lantern.
- Taking a reply back only gives up that reply's share. If a reply added two torches and you have used one by hand since, undoing the reply takes the other one, not more.
- **A full pack takes no new kind of item.** The change is turned down, and Recent changes says so: "Jack's pack is full, so Lantern was not added." More of something already carried always fits.
- Taking away something nobody has is turned down the same way. So is a name that could mean two different items in the pack.

**Kept for the whole campaign.** A character's pack and the party's stash are the same in every story and chapter of one campaign. Another campaign starts with empty packs, even for the same character.

**In [[Settings]], under Playing a chapter, in Items:**

- **Switch off** the whole thing. Nothing is sent, nothing is recorded, and the pack button goes. What is carried is kept for when it is switched on again.
- **The narrator records changes.** Off: the narrator is still told what is carried, but only you change it.
- **A short notice when the story changes an item.**
- **Boxes in a pack** (8 to 32, starting at 16) and **boxes in the party stash** (4 to 24, starting at 8). Making a pack smaller never throws anything away.

## Why it's there

> [!quote] Dazia, 12 Dec 2026
> "we need to bring in the present characters panel and the inventory system and the dice and the quest system which I'd like all of those rewritten"

So this is DES's inventory written again from nothing. DES was read only to learn what an inventory should do. See [[Ground rules]].

A narrator that is not told what you carry invents it: a sword you never bought, a key you already used. A list it is given with every reply, and a way for it to change that list, keeps the story honest about what is in your pockets.

Three things are different from DES on purpose, each to leave one of its problems behind (see [[Left behind from DES]]):

- **Kept with the campaign, not with one chat.** In DES what you carried lived in a chat. In DWE a chapter is one chat, so a pack kept there would empty itself at every new chapter.
- **Nothing is written on a message.** DES wrote what each reply changed onto the reply itself, and had to keep that in step through every swipe and edit. DWE keeps one list of the changes that are in the packs now and holds it against the chat as it stands, in one step that is the same for a swipe, an edit, a delete and a new reply.
- **Found by id.** A pack belongs to a character's id, and the file to the campaign's id, so a rename breaks nothing. See [[Ids, not names]].

## How it works

- **The file.** One file for each campaign holds every pack, the stash, the list of changes that replies made, and the recent changes. A pack is found by its character's id. Neither the campaign nor the character points at the other, so the rule that nothing ties a campaign to a character still holds. See [[Saved files]].
- **The tag** is a note tag, one of the three ways a part joins a chapter. See [[Parts inside a chapter]]. It reads `+` or `-`, how many, the item, and a few words in brackets, with semicolons between changes. It forgives a model's habits: "3x", "x3", "three", a list with bullets, "gains" and "loses".
- **Keeping in step.** After a reply is finished, and after any message is swiped, edited or deleted, the chat is read for its tags and held against the list of changes already made. A change whose reply is gone, or says something else now, is taken back. A change in the chat that is not on the list is made. A reply that is still being written is left alone until it is whole.
- **What the narrator is told** is two entries in the [[Prompt registry]]: how to record a change (with the character card, so it stays put), and what is carried now (inside the chat, one message from the end, because it changes). The second is written again whenever a pack changes, by you or by the story. How to record a change is a rule and is always sent whole; what is carried counts toward the "Items and quests" share of the prompt, and shows in the [[Prompt viewer]]. See [[Space limits]].
- **The panel** is a tool in the chapter's one drawer. It is not redrawn while you are typing in one of its forms.
- **Symbols** are drawn for this project, like the campaign symbols, and some are shared with them. See [[Campaign symbols]].

## Rules to keep

- The chat is the one record of what the story said. Nothing about items is stored on a message.
- Every way the items change because of the chat goes through the one step that holds the list against the chat. No second path for a swipe or an edit.
- An empty chat is never taken as "every reply is gone". It is far more likely a chat that has not been read yet, so nothing is taken back on its word.
- The items part never listens to a reply's single words as they arrive. Only the chapter view does that. It hears whole events: a reply finished, a message changed.
- A campaign's items are found by the campaign's id and a pack by the character's id. No link is added from a campaign to a character.
- A symbol's id is never renamed or reused, and none comes from an icon set.
- Removing an item by hand asks first.

## Waiting on Dazia

- **How far a pack travels.** Built as one pack per character per campaign. Asked on 12 Dec 2026, with two other choices: the pack follows the character everywhere, or one pack per story. Not answered yet.
- **Switched on from the start.**
- **Only the characters you play have packs.** NPCs carry nothing that is tracked.
- **Boxes, not lists.** DES at one time kept clothing, things stored in named places, and property as lists of their own. Here there is a pack and a stash, and a note on each item.
- **16 boxes in a pack and 8 in the stash** to start with, and that a full pack turns a new kind of item down.
- **The 69 symbols** were drawn for the project, and one is picked from the item's name.
- **Only the tag.** DES could also let the model record a change by calling a tool. That was not brought over.

## Known gaps

- Tried inside a real SillyTavern started for the tests (version 1.19.1, with a pretend model): the narrator is sent the rules and the list, a reply's tag fills the pack, asking for a reply again gives back what the old one changed before the new one is asked for, deleting a reply takes its items with it, and switched off nothing is sent. Not tried in your own SillyTavern, on a real phone, or with a real model. Whether a real model writes the tag reliably is the first thing to find out. See [[Not tried for real yet]].
- Deleting a campaign leaves its items file behind.
- A world saved as one file does not carry what is carried in its campaigns yet. See [[Export and import a world]].
- There is no way to look at a campaign's packs outside a chapter.
- A finished chapter shows the small rows in its text, but has no pack button.
- Items cannot be dragged between boxes, and the boxes cannot be put in an order of your own.
- With several of your characters in one chapter, the narrator must name whose pack it means. A change with no name it can match is turned down and shown in Recent changes.

## Where it lives

`src/items.js` (the model: packs, the stash, making a change and taking it back, holding the list against the chat), `src/itemMarks.js` (reading the tag, and the small row in Doom Scroll), `src/itemSymbols.js` (the 69 symbols and picking one from a name), `src/itemStore.js` (the file for each campaign), `src/itemPrompt.js` (what the narrator is told), `src/itemsPlay.js` (keeps the items in step with the open chapter, and the changes made by hand), `src/itemScreens.js` (the panel's markup and the Settings section), `src/itemsPanel.js` (the tool in the chapter's drawer), `items.css` (its sheet). Its lines in shared files: `src/speech.js` (the tag's name), `src/prompts.js` (the two entries), `index.js`.

## Related

- [[Parts inside a chapter]]
- [[Chapter view]]
- [[Doom Scroll]]
- [[Prompt registry]]
- [[Settings]]
- [[Campaign symbols]]
