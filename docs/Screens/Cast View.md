---
tags:
  - dwe/screen
status: on main
since: PR 29
changed: PR 44
updated: 2026-12-18
---
# Cast View

The panel beside the chat that shows the scene as it stands: the time, the weather, the place, and a card for everyone who is there. DES called it the Present Characters Panel.

![[cast-chat-rows-desktop.webp]]

## What it does

Open a chapter and the Cast View is there with it.

**On a wide screen** it is a column to the left of the chat.

- **The scene** at the top: time, date, weather and place, as the narrator last reported them. Press it for the scene's sheet.
- **A card for everyone in the scene.** The characters you play come first, marked **You**. Then everyone else, in the order the story met them. A card shows the character's portrait, or their mood picture when the Workshop has one for the mood they are in. A Workshop character with no picture can have one drawn by themselves after the next reply: see [[Missing portraits]].
- **Speaking** shows on the card of whoever is talking while a reply is being written. **Arriving** shows on someone you have just brought in.
- **Earlier in this chapter** folds open to show everyone who was in the chapter and has since left.

**On a phone** it is one row between the chat and the message box: a small tile for the scene, then a face for each character, then a **+**. The row scrolls sideways inside itself. It steps out of the way while you type, so the keyboard does not squeeze the chat.

![[cast-view-phone.webp]]

**On a phone, swipe from the left** and the Cast View comes in as the whole screen, to scroll through: the scene at the top, then a large card for each character with their picture and what the tracker last said of them (mood, what they are doing, what they are wearing, what they are thinking). A tap on a card opens the same sheet. Swipe back, or press ✕, and the row of faces is as it was. See [[Phone gestures]].

![[cast-view-full-phone.webp]]

**Press a card** and a sheet opens for that character:

- what the tracker last said of them: mood, what they are doing, what they are wearing, and a private thought;
- what the Workshop knows: description, looks, stats;
- **Open in the Workshop**, and **Hide**, which takes their card off the Cast View for this chapter. Hiding never takes a character out of the story. The narrator still knows they are there.

![[cast-view-character-desktop.webp]]

**Someone the narrator made up.** A speaker the Workshop does not know, a guard or a barman, still gets a card, by the name the story gave them. Their sheet says "Not in the Workshop" and offers **Add to the Workshop**, which makes them an NPC by that name in one press.

**The + button** opens "Bring someone in". Type to find a Workshop character and press them. They are in the scene at once, marked Arriving, and the narrator is told with the very next reply to write their arrival. The same sheet lists everyone you have hidden, each with **Show again**.

![[cast-view-arriving-desktop.webp]]

**Press the scene** and its sheet shows every fact being tracked, and under it the choices: whether the tracker is on, which facts of the scene it keeps, which details of each character it keeps, and a box to add a fact of your own, such as "Moon phase". The on and off switch is in [[Settings]] as well, under Playing a chapter. See [[Scene tracker]].

![[cast-view-scene-desktop.webp]]

**The button in the chapter's header** (two heads and a count) folds the Cast View away and brings it back. Each device remembers its own choice, so a phone can keep it shut while a desk keeps it open.

**A finished chapter** shows "In this chapter": everyone it had, and the scene as its last reply left it. Nothing there can be changed.

## Why it's there

Dazia asked for it on 12 Dec 2026, with the inventory, the dice and the quests: "we need to bring in the present characters panel ... which I'd like all of those rewritten".

Asked how the Cast View should know who is in the scene, Dazia chose the full tracker the same day: "We are going to need a full tracker anyway for time and weather and whatever else". So the Cast View shows the scene's own state as well as its people. See [[Scene tracker]].

A long scene is easy to lose track of. Who is still in the room? What time is it? Did she take her coat off? The Cast View keeps the answers in sight without scrolling back, and lets you put someone into the scene on purpose instead of hoping the narrator brings them.

It is also where "who is in the scene" is decided for the rest of DWE. Personalities, and what each character remembers (see [[Canon memory]]), are told to the narrator for the characters on this list. See [[Who is in the scene]].

## How it works

- Everything on it is read from the chat, every time. The [[Scene tracker]] block at the end of the newest reply says who is here and what the scene is like. Nothing is copied out of a message and kept, so swiping, editing or deleting a reply can never leave a stale card behind.
- While a reply is being written, the last finished block still stands, and anyone who speaks joins at once. A block that is half written is ignored until it is whole, so no card is ever made from half a name.
- When a reply has no block, or a broken one, the chat itself is read: whoever spoke or was named in the last six messages is here.
- What you asked for, who you brought in and who you hid, is kept on the chapter in its world's file, so it is the same on every device.
- A card and its sheet show each character as the chapter's campaign has them: their own version for that campaign where they have one, Base where they do not. Cast View does nothing for this itself. It is handed the characters that way with the chapter. See [[Campaign versions]].
- It joins the chapter the way every part inside a chapter does. See [[Parts inside a chapter]]. It is a column of its own, not the shared drawer, so the inventory or the quests can be open beside it.
- The whole-screen page on a phone is the same panel, not a second one: it is marked as a page and its sheet lays it out large. The same cards are changed in place, and each one's lines come from the same place as its sheet's. See [[Phone gestures]].
- It was written fresh. DES's panel was read for what it did, and none of its code was brought over. The one exception to fresh code covers how Doom Scroll looks, not this panel. See [[Ground rules]].

## Rules to keep

- **One list of who is here.** The Cast View's list is the list. Nothing else works out who is in the scene for itself. See [[Who is in the scene]].
- Nothing a reply said is stored outside the chat. Only what the person asked for (brought in, hidden) is saved.
- Hide takes a card off the Cast View. It never changes what the narrator is told.
- A name the Workshop does not know gets a card of its own. Nobody is matched to a Workshop character by a guess.
- No hover or moving styles on the cards while the chat scrolls, for the same reason as [[Doom Scroll]]: they slow scrolling.
- The page never scrolls sideways. The phone's row scrolls inside itself.

## Waiting on Dazia

- **Which details the tracker keeps for each character.** Asked on 12 Dec 2026, not answered. Until then it is mood, what they are doing, what they are wearing and a private thought.
- **The column is on the left** of the chat on a wide screen. DES had its panel on the right. The right is where the shared drawer for items and quests opens.
- **On a phone the row hides while you type.**
- **On a phone the row stays, and the whole-screen page is a second way to see it.** What a large card shows (picture, name, and the tracker's lines) is Claude's choice. See [[Phone gestures]].
- **Everyone who has left is kept under "Earlier in this chapter"** and is not dropped.
- **Hide is per chapter,** and a hidden character is still told to the narrator.
- **Someone brought in is announced to the narrator once,** in the next reply only.
- **Left out from DES's panel:** the thought bubbles drawn over the chat, relationship badges, stats bars on the cards, and the panel's own themes. Relationships wait for their overhaul. See [[Left behind from DES]].

## Known gaps

- Not tried in your own SillyTavern, on a real phone, or with a real model. See [[Not tried for real yet]].
- It depends on the model writing the block. A model that leaves it out gets the fallback: whoever spoke or was named lately.
- A character's card cannot be dragged to another place in the row.
- Nothing can be typed over what the tracker says. To correct the scene, edit the block in the reply, or say it in the story.
- A character added from a card gets a name and a colour only. The rest is filled in at the Workshop.
- It is not shown on an ordinary chat in Doom Scroll, only in chapters. See [[Ordinary chats in Doom Scroll]].

## Where it lives

`src/castView.js` (the only file that touches its part of the page), `src/castViewScreens.js` (its markup), `cast-view.css` (its sheet, the whole-screen page included), `src/sidePages.js` (slides that page in), `src/castKeeper.js` (the list for the chapter in play, and bring in, hide, show again, add to the Workshop), `src/castHere.js` (who is here, read from the chat), `src/sceneTracker.js` (the block), `src/model.js` (`cast` on a chapter).

## Related

- [[Scene tracker]]
- [[Who is in the scene]]
- [[Phone gestures]]
- [[Chapter view]]
- [[Doom Scroll]]
- [[Parts inside a chapter]]
- [[Workshop]]
