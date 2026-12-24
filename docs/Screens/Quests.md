---
tags:
  - dwe/screen
status: on main
since: PR 24
changed: PR 28
updated: 2026-12-12
---
# Quests

What the player characters are working toward in a story: one main quest, any number of side quests, and the ones that ended. Kept on the story, shown on its screen and beside the chat, and told to the narrator with every reply.

![[quests-story-desktop.webp]]

## What it does

**Where you find them.** In two places, and it is the same list in both:

- on a story's own screen, under its chapters (the picture above; see [[Chapter list]]);
- in the [[Chapter view]], behind the small pennant button in the header. The number on it is how many quests are open. It opens the drawer beside the chat.

![[quests-chapter-desktop.webp]]

**A quest** has a title, and "what is known about it": who asked, where it leads, what stands in the way. The narrator is told both. Under it, in small letters, is the chapter it was added in.

**The main quest.** One open quest at most is the main quest. It is listed first and glows. Making another quest the main one turns the old one into a side quest. A story can also have no main quest.

**On an open quest:**

- **Complete** ends it as completed.
- **Cut to it** skips the story ahead to this quest. Only in a chapter that is being played. See below.
- **Edit** changes its words.
- **More** unfolds **Make it the main quest** (or a side quest), **Abandon** and **Delete**.

**Ended quests are kept.** A completed or abandoned quest moves into **Ended quests**, folded away under the list, with its tag, the chapter it ended in and how long ago. There you can write how it ended in one line, **Reopen** it, or **Delete** it. Only Delete takes a quest away for good, and it asks first.

**+ New quest** opens a small form: the quest, what is known about it, and a tick for "This is the main quest". The first quest of a story starts with that tick on.

### The narrator points quests out, and you decide

The narrator never changes the list. At the bottom of the list is a switch, **Let the narrator point out quests**. It starts on, and each story has its own.

While it is on, a reply that gives your characters a new goal, or plainly settles an open quest, can say so. DWE then offers it to you over the message box:

![[quests-offer-phone.webp]]

- **New quest?** with **Add** and **No**.
- **Completed?** with **Mark done** and **Not yet**.

Nothing changes until you press one. The same offers sit at the top of the drawer, and the pennant button glows while one is waiting. An offer you answered is not made again.

In the chat, the reply keeps one quiet line where the narrator pointed the quest out ("Quest pointed out: …"), so the story's record still shows it later.

If you swipe that reply away, edit the note out or delete the message, the offer goes with it.

### Cut to it

**Cut to it** on a quest asks one thing, "When does it begin?" (by nightfall, after the thaw; it can be left empty), and then asks the narrator for a reply that skips ahead:

1. a short passage that sums up the time between now and the quest, without playing it out;
2. then the quest's first scene, stopped at its threshold, with the first move left to you.

The quest becomes the main quest. While the cut is on, the drawer says so and has **Call it off**. Asking for the reply again, swiping it or continuing it keeps the cut, so you can ask for another version of the skip. Your next message ends it.

### On a phone

The drawer takes the whole screen, and closes with its ✕.

![[quests-chapter-phone.webp]]

### In a finished chapter

The pennant and the drawer are there, and the list can still be changed, because quests belong to the story and not to the chapter. Nothing is offered and nothing can be cut to. See [[Finished chapters]].

## Why it's there

> [!quote] Dazia, 12 Dec 2026
> "we need to bring in the present characters panel and the inventory system and the dice and the quest system which I'd like all of those rewritten"

DES had quests. These are written fresh: DES was read to learn what its quests did, and none of its code was brought over. See [[Ground rules]].

Quests sit on the **story** because Dazia decided on 10 Dec 2026, in the design document, that a story holds its own canon, quests and continuity. So a quest carries from one chapter of the story to the next, and two stories in one campaign each have their own.

The rebuild was also the chance to leave DES's quest troubles behind (see [[Why it was rebuilt]]):

- Every quest has its own id. Nothing finds a quest by its title or by where it stands in the list, so two quests with the same name, or a renamed one, are never mixed up.
- Ended quests are kept, and can be opened again.
- The narrator cannot quietly rewrite the list behind your back. It points out; you decide.
- What the narrator is told about quests is two entries in the one [[Prompt registry]], which are cleared when you leave the chapter. How to point out a quest, and the cut, are rules and always sent whole; the list of quests counts toward the "Items and quests" share of the prompt, and shows in the [[Prompt viewer]]. See [[Space limits]].

## How it works

- The quests are part of the story's record inside the world's file. See [[Saved files]] and [[Storage]].
- Every change is made to the world as the store holds it at that moment, then the screens are handed the saved copy. So a change made from the chapter view and one made from the story's screen never undo each other.
- With every reply the narrator is told the main quest, the side quests and the last few that ended, and that it must never complete or advance one for your characters.
- **Pointing out** is a note tag: a small `quests` tag at the end of a reply, never shown as words, and held back while the reply is still being written. See [[Parts inside a chapter]].
- What is offered is read from the chat as it stands, from the latest 20 messages. Nothing is stored on a message. That is why an offer disappears with the reply it came from.
- **The cut** is one more entry in the prompt registry. It is there for the reply that is the cut and for any new version of it, and it is taken out before the prompt for anything later is built.
- The cut's reply is asked for the ordinary way, so it keeps going when the phone locks like any other. See [[Replies when the phone locks]].
- In the chapter view the quests are a tool: a button in the header and the one drawer every tool shares. See [[Parts inside a chapter]].

## Rules to keep

- A quest is found by its id, never by its title or its place in the list.
- The narrator never changes the list by itself. Whether it ever should is Dazia's to decide; do not build it without their word.
- Completed and abandoned quests are kept. Only Delete removes one, and it asks first.
- Every change goes through the store's "change the world as it is now", never through a screen's own copy of the world.
- Nothing about an offer is stored on a message. Offers are read from the chat as it stands.
- The cut is ended before SillyTavern builds the next prompt. The quests hear "a reply is starting" before the part that writes the prompts does: keep that order.
- An ordinary chat gets none of this. See [[Ordinary chats in Doom Scroll]].

## Waiting on Dazia

- **The narrator points quests out and you decide.** Asked on a card on 12 Dec 2026 with three choices: the narrator suggests and you decide (built), the narrator changes quests itself, or only you change them. Not answered yet.
- **One main quest at most,** and the first quest of a story starts as the main one.
- **Abandon and Complete do not ask first,** because Reopen undoes either. Delete asks.
- **Cut to it makes the quest the main quest.**
- **Quest ideas on request are not built.** DES could suggest quest hooks when asked. That was announced as a second step and waits on Dazia's word. See [[Coming next]].
- **No quest log in SillyTavern's own chat screen.** Quests show only in DWE's screens.

## Known gaps

- Not tried in your own SillyTavern, with a real model, or on a real phone. Whether a real model writes the `quests` note when it should, and only then, is not known. See [[Not tried for real yet]].
- The narrator can only point out a new quest or a completed one. It cannot suggest abandoning one or changing its words.
- A quest has no steps, no reward and no giver of its own. Write those in "what is known about it".
- Quests are not part of [[Make this chat a chapter]]. The quests DES kept for a story do come over with [[Copy from DES]], once for each story.

## Where it lives

`src/quests.js` (the list, the main quest, ending and reopening, the cut, what the narrator is told, reading what it pointed out), `src/questScreens.js` (the markup: the list, the forms, the header button, the offers, the line a note leaves in a reply), `src/questActions.js` (what the buttons do, and the chapter view's tool), `quests.css`. Also a line each in `src/model.js` (a story reads its quests), `src/prompts.js` (three entries), `src/speech.js` (the note tag) and `index.js` (wiring).

## Related

- [[Parts inside a chapter]]
- [[Chapter list]]
- [[Chapter view]]
- [[Prompt registry]]
- [[World, Campaign, Story, Chapter]]
