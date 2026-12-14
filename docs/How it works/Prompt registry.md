---
tags:
  - dwe/how-it-works
status: on main
since: step 2b
changed: PR NN
updated: 2026-12-14
---
# Prompt registry

The one list of everything DWE adds to a prompt.

## What it does

Every piece of text DWE puts in front of the AI is an entry in one list. Each entry has a key, a label, where it goes, and a function that builds its text from the chapter in play. Today there are fourteen:

| Entry | What it tells the narrator |
| --- | --- |
| **Narrator and setting** | That it is the narrator of an ongoing roleplay, voices every character except the player characters, and never writes the player characters' actions, words or thoughts. Then the world, the campaign and the story, each with its description; the chapter's title; and the player characters with their pronouns and descriptions. |
| **Who is speaking** | How to mark each spoken line: by the speaker's name and mood, by their colour, or by both, and which colours are taken. See [[Speaker marks]]. |
| **Who is speaking: the reminder** | The same rule again in one line. Placed inside the chat, one message from the end, near where the reply is written. See [[Speaker marks]]. |
| **Scene tracker** | To end every reply with the hidden scene block, and which lines it has. Empty while the tracker is off. See [[Scene tracker]]. |
| **Someone brought into the scene** | That a character you brought in from the [[Cast View]] arrives now. Placed at the very end of the chat, and empty once a reply has answered it. |
| **The cast in the scene** | A short note on each Workshop character in the scene: their personality, some of their quotes, how they stand with the others there, and their past. Placed inside the chat, four messages from the end. See [[Who is in the scene]]. |
| **The player characters' past** | What has happened in this campaign to the characters you play, from their memory, a line for each. Never how they feel about anyone. It counts as relationships, like what the cast remembers. Placed inside the chat, four messages from the end. See [[Canon memory]]. |
| **The story's quests** | The main quest, the side quests and the last few that ended, and that it must never complete or advance one for the player characters. Placed inside the chat, one message from the end. Empty when the story has no quests. See [[Quests]]. |
| **How a reply points out a quest** | How to note a new goal or a settled quest at the end of a reply, in a tag that is never shown. Only while the story's switch is on. See [[Quests]]. |
| **Cut to a quest** | For one reply and its new versions only: skip ahead to a quest you picked. Placed at the very end of the chat. See [[Quests]]. |
| **How items are recorded** | That the player characters carry items, to keep to the list, and how to say in a small tag at the end of a reply that one changed hands. Empty while items are off or the narrator may not change them. See [[Items]]. |
| **Items carried now** | What each player character and the party's stash hold. Placed inside the chat, one message from the end, because it changes. See [[Items]]. |
| **Dice: how the narrator calls for a roll** | The tag to write, the stats and skills by name, the difficulty words, and how often to call. Empty when the dice are off or there are no stats. See [[Dice]]. |
| **Dice: the rolls this reply must play out** | Each roll that has been made and not yet told, in plain words, and that it is final. Placed at the very end of the chat. Empty when there is none. See [[How a roll is kept]]. |

When no chapter is in play, every entry's text is empty, which clears it.

An entry gives its text as **pieces**: one description, one character's personality, one rule. Each piece says what kind of text it is (a rule, the setting, personality, relationships, canon), and each kind has a share of the room in the prompt. Before every reply the pieces are measured and fitted to those shares, and what was kept is what is written. See [[Space limits]]. The [[Prompt viewer]] shows the result, piece by piece.

Lorebook text does not go through this list. It reaches the prompt through SillyTavern's own lorebook engine. See [[How lore reaches a reply]].

## Why it's there

In DES, many parts of the code wrote into the prompt on their own. Text lingered after you left a scene, pieces overlapped, and nobody could say for sure what the AI was being told. Leaving that behind was one of the reasons for the rebuild. See [[Why it was rebuilt]].

With one registry:

- one place writes every prompt, and the same place clears them all;
- anything DWE says to the AI can be listed, which is what the [[Prompt viewer]] does;
- everything can be measured in one place, which is what keeps each kind of text to its share ([[Space limits]]);
- a new feature that needs to tell the AI something adds one entry, and gets the clearing for free.

## How it works

- Entries are built before every reply, from the chapter as it stands then. See [[Playing a chapter]].
- An entry's builder answers either plain text (one piece of the entry's own kind) or a list of pieces. A piece carries its text, its kind, a label for the viewer, and optionally a group it belongs to and whether it is that group's heading. A heading is only sent while something under it is.
- The pieces are listed with what matters most first. When a kind is over its share, what is left out comes from the end of the list.
- SillyTavern waits while this is done, so the prompt it builds always has the fitted text.
- They are handed to SillyTavern through its own way for extensions to add prompt text, as system text placed with the character card, before the chat.
- An entry can also be placed inside the chat, a set number of messages from the end. The cast in the scene is placed that way, and the rolls to play out sit at the very end.
- For a new message the entries are built twice: when SillyTavern starts on the reply, and again once your message is in the chat, because at the start it is not there yet. See [[Who is in the scene]].

## Rules to keep

- Nothing else calls SillyTavern's prompt function. A new piece of prompt text is a new entry here.
- A new entry names its kind (`section`). Without one its text lands in "Everything else", which has a small share on purpose.
- An instruction the narrator can't do without is a rule (`section: 'rules'`), and rules are never trimmed. Keep them short.
- Anything told about a character while they are in the scene is not a new entry. It joins that character's block in the cast entry. See [[Who is in the scene]].
- The speaker marks are written by this file and read by `src/speech.js`, nowhere else, and both use the same names for them.

## Known gaps

- An NPC's Identity description is not in any entry yet. Their personality and quotes are.
- A memory update's own question to the AI does not go through this list. It is a request outside the chat, with a prompt of its own. See [[Canon memory]].

## Where it lives

`src/prompts.js` (the list), `src/promptPlan.js` and `src/promptPipe.js` (fit it and write it; see [[Space limits]]), `src/sillytavern.js` (`applyPrompts` hands it over).

## Related

- [[Space limits]]
- [[Prompt viewer]]
- [[Speaker marks]]
- [[Playing a chapter]]
- [[Parts inside a chapter]]
- [[Quests]]
- [[Dice]]
- [[Canon memory]]
