---
tags:
  - dwe/how-it-works
status: on main
since: PR 31
changed: PR 40
updated: 2026-12-14
---
# Canon memory

Every so many messages, DWE asks the AI one extra question: what did those messages establish? The answer is written down in two places, the story's Canon lorebook and each character's own memory, so later replies and later chapters stay true to it.

## What it does

While a chapter is played, one request goes out after every 10 messages, to start with. It reads the last 20 and answers with four things.

| What it finds | Where it goes | When the narrator hears it |
| --- | --- | --- |
| **History:** what happened, a sentence each. | The story's **Canon lorebook**, one entry for each chapter. A long chapter's history carries on in a second and a third entry. | Always, in every chapter of that story, while there is room. The newest is kept longest. |
| **Canon:** lasting facts about the world, and about people, places and things that are not Workshop characters. | The same Canon lorebook, one entry for each name. | When the name or one of its keywords comes up, like any lorebook entry. |
| **Character facts:** lasting facts about your Workshop characters. | With the character, in a file of their own. | Whenever that character is in the scene. |
| **Relationships:** how one Workshop character stands with another now, and what has happened between them. | With the first character, the one whose view it is. | Whenever both are in the scene. |

- **The Canon lorebook** is a real SillyTavern lorebook, named "Canon - " and the story's name (a dash and no colon, because SillyTavern keeps a book as a file of its name and a file name can't hold a colon; if that name is taken, a number is added). It is made the first time there is something to write, and attached to the story, so every chapter of the story uses it. It carries a small mark inside it saying which story it is the Canon of, and memory finds it by that mark, so it can be renamed. In every other way it is an ordinary lorebook: open it on the [[Lorebooks tab]], or in SillyTavern's own World Info, and change anything.
- **A character's memory is kept apart for each campaign.** Every story in one campaign shares it. Another campaign starts with a clean page. It is shown on the character's [[Memory tab]].
- **A relationship has two sides, kept apart.** How Mara sees Jack is kept with Mara. How Jack sees Mara is kept with Jack. A pair is only written about once the two have dealt with each other.
- **What the narrator is told.** In the note on each character in the scene (see [[Who is in the scene]]), a line for each other person there, such as "With Jack: Annoyed with him, but still gives him work.", and then "Their past:" with what has happened to them.
- **The characters you play:** the narrator is told their past, in a short list of its own. It is never told how they feel about anyone. That is yours to play.
- **A passing notice** says what was noted. Tap it and the chapter opens with the [[Memory panel]] up, where anything wrong can be fixed or deleted.
- **The newest reply waits.** A reply is only read once you have answered it. So a reply you swipe away or ask for again never leaves facts behind.
- **Update now** (in the panel and in [[Settings]]) reads the latest messages at once, the newest reply included.
- **In Settings, under What the narrator is told, in Memory:** switch it off, or change how often it runs and how many messages it reads.

## Why it's there

> [!quote] Dazia, 12 Dec 2026
> "We need to rebuild the rolling memory from des. It would fire every x messages and take the last y messages and pull important info out of them and add them to the "cannon"."

> [!quote] Dazia, 12 Dec 2026
> "I want the Canon still firing and still adding it stuff to the lore books to keep the history and the facts of the chat in order however I also want something whether it's that call or another one to look at the last why messages and track relationships and I want the facts of the relationships to be stored with the characters and loaded when they're in the scene"

It is the first part of the relationships overhaul. Asked whether tracking every pair of characters is realistic, the answer agreed with Dazia was: yes, as long as a pair is only written about once the two have dealt with each other.

Dazia also asked: "I would like facts also stored with characters. That way if you take them into another story they still keep their history". Then, asked whether that history should follow a character into other campaigns as well: **"Keep them apart"** (12 Dec 2026). So it carries between the stories of one campaign, and each campaign keeps its own.

Dazia was not sure whether one call could do it all or whether it would take several passes. One call does all four. A second pass can be added later if one proves too much for a model.

Dazia also saw a snag: "Wouldn't the character have been in the chat for one turn before the lore books loads?" That is why what a character remembers is not left to lorebook keywords. DWE loads it itself for whoever is in the scene, including anyone named in the message you have just sent.

## How it works

- **When.** A moment after a reply finishes, DWE counts the messages that are settled since the last pass. When there are enough, one request goes out. It never holds a reply up.
- **How it is asked.** Through SillyTavern's own way of asking the model outside a chat, on the same connection as your replies. Nothing is added to the chat. See [[SillyTavern bridge]].
- **What it is shown.** The messages, the Workshop characters they name with what is already on record for each, and what the Canon lorebook already says. So it adds what is new and does not repeat itself. The hidden tags other parts leave in a reply (an item gained, a quest pointed out, the scene tracker's block) are left out, so they are not read as part of the story.
- **Reading the answer.** The answer is a small structured list. DWE reads past stray words round it, and keeps what was whole when an answer was cut short.
- **A fact about a Workshop character never goes to the lorebook.** If the model files one under canon, DWE moves it to the character.
- **Writing the Canon lorebook** goes through the same queue the [[Lorebooks tab]] writes through, and like every write of a book it puts only what changed into SillyTavern's book as it stands. A book open on that tab is changed in place, so what you are typing and what memory adds never undo each other. See [[Lorebook library]].
- **An entry is known by its number in the book.** The list of what the last updates noted points at entries that way. If the entry of that number now says something else, because the book was changed in SillyTavern meanwhile, the number is not believed and nothing is changed.
- **How far it has read** is kept with the chapter's chat, along with the last eight updates for the [[Memory panel]].
- **When it fails** (no answer, or an answer in the wrong form), nothing is written and a notice says so once. It is tried again two messages later. After three failures in a row it goes back to the usual pace.
- **Campaign versions.** A character's memory is filed under the character, so every version of them shares the one file, and the part for a campaign is the one that campaign's version plays with. Memory reads only what every version shares (names, who is played), so it works the same whether a campaign has its own version or uses Base. See [[Campaign versions]].
- **Telling the narrator.** What a character remembers is two more parts of their note in the cast entry, not a second listing: how they stand with the others there, and their past. The player characters' past is one more entry. See [[Prompt registry]].
- **Which history is kept when room is short.** A lorebook entry is sent whole or not at all, and the Canon lorebook has its own share of the prompt. So a history entry is kept short (2,000 characters, then the chapter's history carries on in a new one), and the entries are put in an order: the history being written now is above everything, the canon entries whose names came up are next, and older history is below them, the newest of it highest. What a short prompt loses first is the oldest history, and what it keeps to the last is what has just happened. See [[Space limits]].
- **Its share of the prompt.** All of that counts as **Relationships**, which starts with 7% of the room in a prompt, and the Canon lorebook's entries count as **Canon**, which starts with 10%. When Relationships is over its share, the past of the characters in the scene is left out first, then the past of the characters you play, and how the characters stand with each other and with you is kept to the last. Whoever was named longest ago goes first each time. See [[Space limits]]. The [[Prompt viewer]] shows what was sent and what was left out.

## Rules to keep

- One place decides which part of a character's memory a chapter uses: `memoryScopeOf` in `src/memory.js`. Today it answers with the campaign. Change it there and nowhere else.
- Memory never writes into the chat. A pass that fails must leave everything as it was.
- The Canon lorebook is written only through the lorebooks' own queue (`outside` in `src/lorebookActions.js`), never straight to SillyTavern.
- The Canon lorebook is found by the mark inside it, never by its name.
- What a character remembers is loaded by DWE for whoever is in the scene, never by lorebook keyword. Otherwise it would arrive one reply late.
- How a player character feels about anyone is never told to the narrator.
- The newest reply is not read until it is answered.
- In tests, the stand-in model answers a memory pass apart from the narrator's replies, so a test that counts replies is never crossed by one.

## Waiting on Dazia

- **On from the start, every 10 messages, reading the last 20.** The numbers were in the plan; whether they suit real play needs play to tell.
- **One Canon lorebook for each story,** with always-on history entries for each chapter, 2,000 characters to an entry.
- **When the Canon share runs short, the oldest history goes first,** then the canon entries whose names came up, and the history being written is kept to the last. A pass sets those order numbers when the history moves on to a new entry; an order you set by hand stays until then.
- **People who are not in the Workshop are kept only in the Canon lorebook.** Asked on 12 Dec 2026, not answered. The other ways offered: make a Workshop character for them, or ask each time.
- **The same connection and model as your replies.** No separate, cheaper model for memory.
- **One call, not two.**
- **The player characters' past is told, their feelings are not.**
- **Text brought over from DES stands in** for how two characters stand, until memory or you write it. Where DES had a version of the character for the campaign, that version's text is used in that campaign before the character's own. See [[Memory tab]].
- **How much is told:** about 1,400 characters for a character in the scene, and 700 for a player character's past, the newest facts first when there are more.
- **What goes first when room is short:** the cast's past, then the players' past, and relationships last. The plan for the shares did not say; this order was picked because relationships loaded with the scene were what you asked for.

## Known gaps

- Not tried with a real model. Whether yours answers in the form asked for, every time, is the first thing to find out. See [[Not tried for real yet]].
- **Deleting or editing messages does not take back what was noted from them.** Fix it in the [[Memory panel]].
- **Finishing a chapter does not run a last pass.** The final few messages go unread unless you press Update now first.
- **A long chat made into a chapter is only read at its end.** The first pass reads the last 20 messages, not the whole chat.
- **At most 12 Workshop characters are asked about in one pass:** the ones you play, then those the messages name.
- A name the model spells differently from the Workshop is not matched, and that fact is dropped.
- **A character's memory is not in a world's file.** The story's Canon lorebook travels with an exported world; what each character remembers stays behind. See [[World file]].
- Each pass costs one extra request to your AI.

## Where it lives

`src/memoryPass.js` (when a pass is due, what is asked, reading the answer), `src/memoryRun.js` (sending it and filing what it found), `src/memory.js` (a character's facts and relationships, and what is told from them), `src/memoryStore.js` (their files), `src/canonBook.js` (the story's Canon lorebook), `src/memoryReview.js` (the list of what the last updates noted), `src/memoryPrompt.js` (what the narrator is told), `src/castPrompt.js` and `src/prompts.js` (where it joins the prompt), `src/lorebookActions.js` (the lorebooks' queue), `src/sillytavern.js` (asking the model outside the chat).

## Related

- [[Memory panel]]
- [[Memory tab]]
- [[Campaign versions]]
- [[Who is in the scene]]
- [[Prompt registry]]
- [[Space limits]]
- [[Prompt viewer]]
- [[How lore reaches a reply]]
- [[Lorebook library]]
- [[Settings]]
