---
tags:
  - dwe/how-it-works
status: on main
since: PR 15
changed: PR PRNUM
updated: 2026-12-12
---
# Who is in the scene

The one answer to "which characters are here right now", and the note the narrator gets about each of them.

## What it does

**Who is in the scene.** While a chapter is played, DWE keeps one list of the Workshop characters the narrator is voicing at this point. The [[Cast View]] keeps it, and it is the list you see there:

- everyone the newest reply's [[Scene tracker]] block names, whom the Workshop knows;
- anyone who has spoken since that block;
- anyone you brought in by hand from the Cast View;
- anyone your newest message names, first of all, because the narrator has not answered it yet and so no block could have said so;
- the most recently heard of comes first;
- someone you hid from the Cast View still counts. Hiding takes a card away, not a character out of the story;
- the characters you play in that chapter are never on the list. They are the chapter's players already.

When a reply has no block, the list falls back on the chat: everyone who spoke or was named in the last six messages. A name only counts when it is written with its capital letter, so "I hope so" does not bring in a character called Hope.

Someone the narrator made up, whom the Workshop does not know, gets a card in the Cast View and is not on this list. There is nothing kept about them to tell.

**The note about them.** Before each reply the narrator gets a short note on each character on that list, the most recently named first, eight at most:

```
Mara (she/her)
Personality: Dry and guarded. Loyal once won over.
Things Mara would say:
- "You're late. Again."
- "I do trades, not favours."
```

A character with nothing written about them gets no block. If nobody has anything, nothing is sent. The note opens by saying that being listed does not mean a character is present, only that they have come up.

Today a block holds a character's personality and quotes (see [[Personality tab]]), then what they remember: a line for each other person in the scene they have a history with, such as "With Jack: Annoyed with him, but still gives him work.", and "Their past:" with what has happened to them in this campaign. See [[Canon memory]].

## Why it's there

Several parts of DWE need to know who is here: the Cast View, personalities, memory and relationships. If each worked it out its own way, they would disagree, and the narrator would be told about the cast two or three times over.

So there is **one list**, and **one note** with one heading per character. Each new kind of fact about a character adds its lines under that heading.

Telling the narrator only about the characters who are here also keeps the prompt short. A library of hundreds of characters costs nothing until someone walks in.

## How it works

- The list rides on the chapter in play, beside the players. See [[Playing a chapter]]. The Cast View fills it: the chapter asks one function for the list, and the Cast View is that function.
- The note is one entry in the [[Prompt registry]], placed inside the chat, four messages from the end. Text placed there is read last, and the earlier part of the prompt stays as it was from one reply to the next.
- A block is put together from **parts**. Each part answers "what do you have to say about this character?" with a few lines or nothing. Personality is one part, quotes are another, and what a character remembers is two more: how they stand with the others there, and their past. A new part is added to the list of parts and built in its own file.
- A part that needs something fetched first (a file, a count) asks for it through the same hook the other parts inside a chapter use. See [[Parts inside a chapter]]. Everything asked for is waited for before the prompt is written.
- **The prompt is written twice for a new message.** SillyTavern starts on a reply before it has added your new message to the chat, so someone named only in that message would be missed. DWE writes its prompts when the reply starts, and again once your message is in.
- When a reply is asked for again or swiped, the reply being replaced is left out, block and all, so someone only it had brought in is not carried over.
- The note is made as separate pieces (a heading, then each part, for each character) in order of importance. Each piece is of a kind (personality, or relationships for what a character remembers), and each kind keeps to its share of the room in the prompt. When a kind is over, the character named longest ago is left out first, and of what characters remember, their past goes before how they stand with the others; a character's name stays only while something under it does; a quote is sent whole or not at all. See [[Space limits]]. The [[Prompt viewer]] shows each piece and what became of it.

## Rules to keep

- **One notion of who is here.** The Cast View keeps the list, and everything else reads it from the chapter in play. Do not add a second.
- Anything told to the narrator about a character in the scene is a part of that character's block, not a registry entry of its own.
- Anything that acts on who was named uses the reader that insists on the capital letter.
- Both moments of writing the prompt stay, and SillyTavern is made to wait for the second.
- "Everyone the chapter has ever named" is a different list, used only to tell speakers apart by colour in [[Speaker marks]]. Do not mix the two.

## Waiting on Dazia

- Eight characters at most, and four messages from the end. Both are first guesses. So is six messages back, for a reply with no scene block.

## Known gaps

- The list is as good as the narrator's scene block. With no block, "in the scene" means "spoke or was named lately", and someone only talked about can count. See [[Scene tracker]].
- A name typed without its capital in your own message is not picked up.
- Not tried with a real model. See [[Not tried for real yet]].

## Where it lives

`src/castKeeper.js` (the Cast View's list, handed to the chapter in play), `src/castHere.js` (who is here, from the scene blocks and the chat), `src/scene.js` (names in your newest message), `src/castPrompt.js` (the note and its parts), `src/cast.js` (the reader of names), `src/play.js` (keeps the list on the chapter in play, and writes the prompts at both moments), `src/prompts.js` (the entry).

## Related

- [[Cast View]]
- [[Scene tracker]]
- [[Personality tab]]
- [[Canon memory]]
- [[Prompt registry]]
- [[Space limits]]
- [[Prompt viewer]]
- [[Playing a chapter]]
- [[Parts inside a chapter]]
