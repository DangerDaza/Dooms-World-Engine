---
tags:
  - dwe/how-it-works
status: on main
since: PR 29
updated: 2026-12-22
---
# Scene tracker

A short hidden block the narrator ends every reply with, saying what the scene is like right now and who is in it. The [[Cast View]] is drawn from it.

## What it does

With each reply, the narrator is asked to end with a block like this:

```
<scene>
Time: 9:40 PM
Date: Friday
Weather: Heavy rain
Place: Under the Kessler overpass
Cast:
- Mara | Mood: wary | Doing: checking the time | Wearing: grey raincoat | Thinks: He had better have it.
- Rook | Mood: bored | Doing: blocking the door
</scene>
```

You never see it. It is cut out of the words before the reply is drawn, and held back while it is still being written.

**What it keeps is yours to choose,** on the scene's sheet in the [[Cast View]]:

- **About the scene:** time, date, weather and place to start with. Untick any. Add your own, such as "Moon phase", or "Moon phase: new, waxing, full or waning" to say what to put there.
- **About each character in it:** mood, what they are doing, what they are wearing, and one private thought to start with. Untick any, or add your own.
- **Off.** Nothing is asked of the narrator, and the Cast View reads the chat instead. This switch is in [[Settings]] too, under Playing a chapter.

**It is forgiving.** Models do not follow a layout exactly, so every line that can be read is read, and a line that cannot is passed over without spoiling the rest:

- bullets, bold marks and numbering around a line;
- another word for the same thing: "Location" for place, "Present" for cast, "Outfit" for wearing;
- "=" or a dash where the colon should be, or nothing at all after a usual word ("Time 10 PM");
- names on one line ("Cast: Mara; Rook"), or "Cast: none" when nobody else is there;
- a block that was cut short and never closed;
- "same", "unchanged" or "N/A" for a value, which is read as nothing new.

**What it remembers.** Each fact is kept as the newest reply that gave it had it. A reply that leaves the weather out does not lose the weather. The same goes for each character: if a later block says nothing of Mara's coat, she is still wearing it.

**When there is no block.** An older chat, a copied one, or a model that left it out: the chat itself is read. Whoever spoke, or was named in the narration or by you, in the last six messages counts as here. A name only counts with its capital letter, so "I hope so" does not bring in Hope.

**What it costs.** Only the newest block is sent back to the narrator, so it can carry the scene on. Every older block is cut from what is sent. A chapter of five hundred replies spends the words of one block, not five hundred. The chat on disk keeps every block.

## Why it's there

Dazia chose it on 12 Dec 2026. Offered three ways for the Cast View to know who is in the scene (read the chat only, one short hidden line of names, or a full tracker like DES had), the answer was: "We are going to need a full tracker anyway for time and weather and whatever else".

DES had a tracker too, and it broke often. It was one large structured block, so a single slip by the model lost the whole thing, and what it said was copied into storage where it could go stale. This one was written fresh to leave those problems behind:

- **plain lines, one fact to a line,** so a slip spoils one line, not the block;
- **nothing is copied out of the chat,** so a reply that is swiped, edited or deleted takes its block with it;
- **a fallback,** so a missing block costs detail, never the Cast View;
- **old blocks are not sent,** so it does not eat the room a long chapter needs.

## How it works

- The request for the block is one entry in the [[Prompt registry]], "Scene tracker". It sits with the narrator's setup, before the chat. It is marked as a rule the reply depends on, so that the limit on prompt room that is being built leaves it whole. See [[Coming next]].
- The block is a note tag, the same kind of hidden tag the inventory and the dice use. See [[Parts inside a chapter]]. That is what keeps it out of the words on the page.
- Old blocks are cut at the last moment before SillyTavern builds what it sends, through the hook SillyTavern gives extensions for that. It works on a copy of the messages. The chat is never changed. While the tracker is off, every block is cut, so an old one cannot teach the narrator to keep writing them.
- Further back, every hidden tag goes. Anything older than the last 10 messages is sent with none of DWE's hidden tags at all (the scene block, items, quests, rolls, pictures) and none of what DES left in a chat that came from it (Dazia, 22 Dec 2026). Inside those 10, the scene block still goes out on the newest reply only.
- When you bring someone in from the Cast View, a second entry, "Someone brought into the scene", tells the narrator at the very end of the chat to write their arrival. It is gone as soon as a reply has answered it.
- When a reply is asked for again or swiped, the reply being replaced does not count: the scene is the one before it.
- The list of who is here that comes out of all this is the one list the rest of DWE uses. See [[Who is in the scene]].

## Rules to keep

- **Lines, not a structure.** Do not turn the block into JSON or anything else where one slip loses everything.
- **Read from the chat every time.** Nothing the block says is saved anywhere else.
- **Reading never fails.** Whatever a model wrote, the reader answers something and never stops the chapter.
- **Tracker data rides only on the last 10 messages.** Older messages go out with every hidden tag taken off (`src/oldTrackers.js`). A new hidden tag needs nothing for this: it is a note tag, and every note tag is cut there.
- **Only the newest block is sent.** A new hidden block from another part of DWE that repeats every reply should be cut the same way, through the same list of things done before a prompt (`beforePrompt` in `index.js`).
- **The reply being carried on keeps its block.** SillyTavern's Continue writes its copy of the reply back as the reply, so the copy of that one reply is put back whole after the cutting. See [[Carrying a reply on]].
- A fact asked for is a line in the block. A new thing to track is a field on the scene's sheet, not a second block.
- The player characters get no line. The narrator is told so by name.

## Waiting on Dazia

- **The starting fields:** time, date, weather, place; and for each character mood, doing, wearing, thinks. The question about the character details was asked on 12 Dec 2026 and not answered.
- **One choice for the whole app,** not one per world or campaign.
- **Six messages are read** when there is no block.
- **At most 12 facts about the scene and 8 about each character** can be asked for.

## Known gaps

- Not tried with a real model. How well a given model keeps to the block, and what it costs in words, needs play to tell. See [[Not tried for real yet]].
- The block adds words to every reply the model writes. Fewer fields means fewer words.
- Nothing rolls time forward by itself. The narrator says what time it is.
- The scene's facts are shown, and sent back in the newest block, but no other part of DWE uses them yet. Weather does not reach a lorebook, and time does not reach a quest.
- A value cannot be corrected from the Cast View. Edit the block in the reply, or say it in the story.

## Where it lives

`src/sceneTracker.js` (the block: what is asked, how it is read, cutting old ones), `src/oldTrackers.js` (every hidden tag cut from messages older than the last 10), `src/castHere.js` (who is here from the blocks and the chat), `src/castKeeper.js` (the choices, kept in the settings), `src/prompts.js` (the two entries), `src/speech.js` (the tag that hides it), `index.js` and `manifest.json` (the hook that cuts old blocks before a prompt is built).

## Related

- [[Cast View]]
- [[Who is in the scene]]
- [[Prompt registry]]
- [[Parts inside a chapter]]
- [[Speaker marks]]
