---
tags:
  - dwe/how-it-works
status: on main
since: step 2b
updated: 2026-12-12
---
# Stage card

The one hidden SillyTavern character that every chapter's chat sits on.

## What it does

SillyTavern needs every chat to belong to a character card. DWE does not want a card per character or per scene, so it makes one card for itself, called **Narrator**, and puts every chapter's chat on it.

- The card is made the first time a chapter is started or entered. Its file is `dooms-world-engine-stage.png`.
- Its description is empty. Everything the narrator is told comes from the [[Prompt registry]].
- Its note to anyone who finds it in SillyTavern says: "Hosts Dooms World Engine chapters. Kept hidden from the character list; please don't edit or delete it."
- Each chapter's chat is one of its chat files, named after the chapter's title and id, such as `The deal - ch_abc123def4`.

## Why it's there

DES used a narrator card per scene by default, and its data was tangled up with which card was open. In DWE the structure lives in DWE's own files, and SillyTavern's card is only a stage for the chat to stand on. One stage is enough.

Replies come from "Narrator" because in DWE the AI is a narrator who voices every character, not one character on one card.

## How it works

**A chat knows its chapter.** The first line of each chapter's chat file carries a small note, under the key `dwe`, with the ids of its world, campaign, story and chapter. So whenever SillyTavern opens a chat, DWE can tell at once whether it is a chapter, and which. Nothing has to be looked up by file name.

**A new chapter's file** holds that header, then the opening as the narrator's first message when there is one. For [[Make this chat a chapter]], it holds a copy of the other chat's messages instead.

**The header holds only DWE's own line.** Nothing from other extensions is written there.

**Your name in the chat.** While a chapter is in play, SillyTavern's name for you is set to the player characters' names ("Jack", or "Jack and Eli"), so your messages and `{{user}}` read as them. Your own name is kept safe in the settings meanwhile, so a reload can't lose it, and is put back when you leave the chapter.

## Rules to keep

- Every chapter's chat lives on this one card.
- The header of a chapter's chat file holds only `chat_metadata.dwe`.

## Known gaps

- SillyTavern's persona description, or a persona locked to a chat, may still feed into a chapter or override the name.
- The card can be seen and opened in SillyTavern's own character list. Nothing stops someone editing or deleting it.
- A finished chapter's chat can still be opened by hand from the card's chat list. See [[Finished chapters]].

## Where it lives

`src/chapters.js` (the card's name, the chat file's name and first lines), `src/sillytavern.js` (making the card, writing and opening chats), `src/play.js` (the name).

## Related

- [[Playing a chapter]]
- [[Starting a chapter]]
- [[How it sits inside SillyTavern]]
